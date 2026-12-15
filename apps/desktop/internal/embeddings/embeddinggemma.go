package embeddings

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strings"
	"sync"

	"github.com/vladimirvivien/litert-go/pkg/litert"
	"github.com/vladimirvivien/litert-go/pkg/tensor"
)

// EmbeddingGemma is a text-only EmbeddingGemma bundle: a SentencePiece BPE
// tokenizer, a per-token embedder and a transformer text encoder, packaged as
// one .litertlm file.
const (
	// EmbeddingGemmaModelName keys this model family's vectors in the store.
	// The 270m, 440m and 740m bundles share the same text tower, so they share
	// this key; EmbeddingGemma 1 is a different space and would need its own.
	EmbeddingGemmaModelName = "embeddinggemma-2"
	// DefaultEmbeddingGemmaSequenceLength is the text encoder signature used
	// when none is configured. The bundle also has 128, 256, 1024, 2048 and
	// 8192; cost grows with the length, so 512 embeds a page-sized document
	// in a couple of seconds on a desktop CPU.
	DefaultEmbeddingGemmaSequenceLength = 512

	embedderModelType = "tf_lite_embedder"
	encoderModelType  = "tf_lite_text_encoder"

	// EmbeddingGemmaSequenceLengthEnvVar overrides the text encoder length.
	EmbeddingGemmaSequenceLengthEnvVar = "CRAVFTED_EMBEDDING_SEQUENCE_LENGTH"
)

// EmbeddingGemmaOptions configures an EmbeddingGemmaModel.
type EmbeddingGemmaOptions struct {
	// ModelSource is a local .litertlm path or an http(s) URL to download it
	// from. Empty means nothing to run.
	ModelSource string
	// WorkDir caches the downloaded bundle and the models extracted from it.
	// Empty uses os.UserCacheDir()/CraVfted/embeddings.
	WorkDir string
	// SequenceLength picks the text encoder signature (128, 256, 512, 1024,
	// 2048 or 8192) and caps the tokens per document. Zero uses
	// DefaultEmbeddingGemmaSequenceLength.
	SequenceLength int
	// LibDir holds libLiteRt. Empty means: LITERT_LIB if set, otherwise the
	// downloaded runtime in CacheDir.
	LibDir string
	// CacheDir stages the downloaded LiteRT libraries (see RuntimeOptions).
	CacheDir string
	// Logf receives library fetch lines; empty discards them.
	Logf func(format string, args ...any)
	// OnProgress receives download and extraction updates.
	OnProgress func(Progress)
}

// EmbeddingGemmaModel embeds text with the EmbeddingGemma .litertlm bundle.
// It satisfies EmbeddingRuntime and is serialized like LiteRTRuntime: mu is
// held for the whole of one embed, so two callers never share the LiteRT
// engines' input buffers.
type EmbeddingGemmaModel struct {
	opts EmbeddingGemmaOptions

	// mu guards everything from closed down to embeddingWidth. It is held for
	// a whole Prepare or embed: the two LiteRT engines have one set of
	// input buffers each, so two embeds at once would overwrite each other's
	// tokens. Close takes mu too, so it waits for an embed in flight and
	// never frees an engine under it. Nothing inside an embed waits on
	// another lock or goroutine, so holding mu this long cannot deadlock; it
	// only makes a search queue behind an indexer embed (about a second).
	mu     sync.Mutex
	closed bool
	ready  bool

	tokenizer         *SentencePieceTokenizer
	embedder          *litert.Engine
	embedderSignature TFLiteSignature
	encoder           *litert.Engine
	// encoderLengths are the text encoder's signatures up to SequenceLength,
	// shortest first. Each embed runs the shortest one its tokens fit in:
	// attention cost grows with the padded length, so a 12-token query on
	// the 128 signature is several times faster than on 512, and the input
	// mask makes the padding invisible either way.
	encoderLengths  []encoderLength
	encoderSequence int // the longest length, where documents get cut off
	embeddingWidth  int

	// progressMu guards last only. It is a separate lock so Status answers
	// at once while mu is held through a long download or embed.
	progressMu sync.Mutex
	last       Progress
}

// NewEmbeddingGemmaModel prepares a model; nothing is downloaded or loaded
// until Prepare or the first Embed call.
func NewEmbeddingGemmaModel(opts EmbeddingGemmaOptions) *EmbeddingGemmaModel {
	if opts.SequenceLength == 0 {
		opts.SequenceLength = DefaultEmbeddingGemmaSequenceLength
	}
	if opts.WorkDir == "" {
		if cacheDir, err := os.UserCacheDir(); err == nil {
			opts.WorkDir = filepath.Join(cacheDir, "CraVfted", "embeddings")
		}
	}
	return &EmbeddingGemmaModel{opts: opts}
}

// Model names the embedding space in the store. All EmbeddingGemma 2 bundles
// (270m text, 440m text+vision, 740m multimodal) share one text tower, so
// their text vectors are identical and must share a key; a different model
// family gets a different key instead of mixing spaces.
func (m *EmbeddingGemmaModel) Model() string {
	return EmbeddingGemmaModelName
}

// Configured reports whether a model source was set.
func (m *EmbeddingGemmaModel) Configured() bool {
	return m.opts.ModelSource != ""
}

// Status returns the last progress update, for UIs that open after an event.
func (m *EmbeddingGemmaModel) Status() Progress {
	m.progressMu.Lock()
	defer m.progressMu.Unlock()
	return m.last
}

// emit records one update and forwards it to OnProgress, when set.
func (m *EmbeddingGemmaModel) emit(p Progress) {
	m.progressMu.Lock()
	m.last = p
	m.progressMu.Unlock()
	if m.opts.OnProgress != nil {
		m.opts.OnProgress(p)
	}
}

// Prepare stages the LiteRT runtime, the bundle, its extracted models and the
// tokenizer, so the first embed is not the one paying for all of it. It is
// idempotent.
func (m *EmbeddingGemmaModel) Prepare(ctx context.Context) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.prepareLocked(ctx)
}

// Embed turns text into a unit-length 768-d vector, downloading and loading
// the model on first use. It is the document side of the model: use
// EmbedQuery for a search query.
func (m *EmbeddingGemmaModel) Embed(ctx context.Context, text string) ([]float32, error) {
	return m.embedText(ctx, text, false)
}

// EmbedQuery embeds a search query. EmbeddingGemma is asymmetric: a query
// carries a task instruction that documents do not, and embedding it like a
// document still returns neighbours, just noticeably worse ones.
func (m *EmbeddingGemmaModel) EmbedQuery(ctx context.Context, text string) ([]float32, error) {
	return m.embedText(ctx, text, true)
}

// embedText is Embed and EmbedQuery's shared path: lock, prepare, encode.
func (m *EmbeddingGemmaModel) embedText(ctx context.Context, text string, query bool) ([]float32, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := m.prepareLocked(ctx); err != nil {
		return nil, err
	}
	return m.embedLocked(ctx, text, query)
}

// Close releases the compiled models. It is safe to call more than once.
func (m *EmbeddingGemmaModel) Close() error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.closed {
		return nil
	}
	m.closed = true
	var errs []error
	if m.embedder != nil {
		errs = append(errs, m.embedder.Close())
		m.embedder = nil
	}
	if m.encoder != nil {
		errs = append(errs, m.encoder.Close())
		m.encoder = nil
	}
	m.ready = false
	return errors.Join(errs...)
}

// prepareLocked stages and opens everything once. The caller holds m.mu.
func (m *EmbeddingGemmaModel) prepareLocked(ctx context.Context) error {
	if m.ready {
		return nil
	}
	if m.closed {
		return errors.New("embeddings: EmbeddingGemma model closed")
	}
	if m.opts.ModelSource == "" {
		return errors.New("embeddings: no EmbeddingGemma model source configured")
	}
	if m.opts.WorkDir == "" {
		return errors.New("embeddings: EmbeddingGemma needs a work directory to extract models into")
	}

	bundlePath, err := m.stageBundle(ctx)
	if err != nil {
		m.emit(Progress{Phase: PhaseFailed})
		return err
	}
	bundle, err := OpenLitertLMBundle(bundlePath)
	if err != nil {
		m.emit(Progress{Phase: PhaseFailed})
		return err
	}
	// defer closes the bundle file when prepareLocked returns, on success
	// and on every error path below.
	defer bundle.Close()

	m.emit(Progress{Phase: PhaseChecking, File: filepath.Base(bundlePath)})

	tokenizerSection, ok := bundle.FindSection(LitertLMSectionSentencePiece, "")
	if !ok {
		m.emit(Progress{Phase: PhaseFailed})
		return errors.New("embeddings: EmbeddingGemma bundle has no SentencePiece tokenizer")
	}
	tokenizerBytes, err := bundle.ReadSection(tokenizerSection)
	if err != nil {
		m.emit(Progress{Phase: PhaseFailed})
		return err
	}
	tokenizer, err := ParseSentencePieceModel(tokenizerBytes)
	if err != nil {
		m.emit(Progress{Phase: PhaseFailed})
		return err
	}

	modelDir := filepath.Join(m.opts.WorkDir, strings.TrimSuffix(filepath.Base(bundlePath), filepath.Ext(bundlePath)))
	embedderPath, embedderInfo, err := m.extractModel(bundle, filepath.Join(modelDir, "embedder"), "embeddinggemma-embedder.tflite", embedderModelType)
	if err != nil {
		m.emit(Progress{Phase: PhaseFailed})
		return err
	}
	encoderPath, encoderInfo, err := m.extractModel(bundle, filepath.Join(modelDir, "text-encoder"), "embeddinggemma-text-encoder.tflite", encoderModelType)
	if err != nil {
		m.emit(Progress{Phase: PhaseFailed})
		return err
	}

	embedderSignature, err := firstTFLiteSignature(embedderInfo)
	if err != nil {
		m.emit(Progress{Phase: PhaseFailed})
		return fmt.Errorf("embeddings: EmbeddingGemma embedder: %w", err)
	}
	encoderLengths, width, err := selectEncoderSignatures(encoderInfo, m.opts.SequenceLength)
	if err != nil {
		m.emit(Progress{Phase: PhaseFailed})
		return err
	}
	if len(embedderSignature.Inputs) == 0 {
		m.emit(Progress{Phase: PhaseFailed})
		return errors.New("embeddings: EmbeddingGemma embedder has no input")
	}
	if len(embedderSignature.Outputs) == 0 {
		m.emit(Progress{Phase: PhaseFailed})
		return errors.New("embeddings: EmbeddingGemma embedder has no output")
	}
	if embedderWidth := lastShapeDim(embedderSignature.Outputs[0].Shape); embedderWidth > 0 && embedderWidth != width {
		m.emit(Progress{Phase: PhaseFailed})
		return fmt.Errorf("embeddings: embedder outputs %d dims but the text encoder takes %d", embedderWidth, width)
	}

	libDir, err := stageLiteRTLibrary(ctx, m.opts.LibDir, m.opts.CacheDir, m.opts.Logf, func(p Progress) {
		// The bundle reports ready only once everything is staged; a mid-way
		// "runtime ready" would tell the UI it can stop waiting.
		if p.Phase != PhaseReady {
			m.emit(p)
		}
	})
	if err != nil {
		m.emit(Progress{Phase: PhaseFailed})
		return err
	}
	embedder, err := litert.Open(ctx, embedderPath,
		litert.WithLibDir(libDir),
		litert.WithAccelerator(litert.AccelCPU),
		litert.WithLogSeverity(litert.LogWarning),
	)
	if err != nil {
		m.emit(Progress{Phase: PhaseFailed})
		return fmt.Errorf("embeddings: open EmbeddingGemma embedder: %w", err)
	}
	encoder, err := litert.Open(ctx, encoderPath,
		litert.WithLibDir(libDir),
		litert.WithAccelerator(litert.AccelCPU),
		litert.WithLogSeverity(litert.LogWarning),
	)
	if err != nil {
		embedder.Close()
		m.emit(Progress{Phase: PhaseFailed})
		return fmt.Errorf("embeddings: open EmbeddingGemma text encoder: %w", err)
	}

	m.tokenizer = tokenizer
	m.embedder = embedder
	m.embedderSignature = embedderSignature
	m.encoder = encoder
	m.encoderLengths = encoderLengths
	m.encoderSequence = encoderLengths[len(encoderLengths)-1].sequence
	m.embeddingWidth = width
	m.ready = true
	m.emit(Progress{Phase: PhaseReady, File: filepath.Base(bundlePath)})
	return nil
}

// stageBundle returns a local path to the bundle, downloading it first when
// ModelSource is a URL and the file is not cached yet.
func (m *EmbeddingGemmaModel) stageBundle(ctx context.Context) (string, error) {
	remote, base := describeModelSource(m.opts.ModelSource)
	if !remote {
		return m.opts.ModelSource, nil
	}
	if m.opts.WorkDir == "" {
		return "", errors.New("embeddings: downloading a model needs a work directory")
	}
	destination := filepath.Join(m.opts.WorkDir, base)
	if info, err := os.Stat(destination); err == nil && info.Size() > 0 {
		return destination, nil
	}
	if err := downloadToFile(ctx, m.opts.ModelSource, destination, m.emit); err != nil {
		return "", err
	}
	return destination, nil
}

// extractModel writes one .tflite section and its external weights next to
// each other, then returns the model path and its parsed info. LiteRT's weight
// loader looks for a file named after the model's ExternalBufferGroup, so the
// weights keep that exact name.
func (m *EmbeddingGemmaModel) extractModel(bundle *LitertLMBundle, dir, fileName, modelType string) (string, *TFLiteModelInfo, error) {
	modelSection, ok := bundle.FindSection(LitertLMSectionTFLiteModel, modelType)
	if !ok {
		return "", nil, fmt.Errorf("embeddings: EmbeddingGemma bundle has no %q model", modelType)
	}
	weightsSection, ok := bundle.FindSection(LitertLMSectionTFLiteWeights, modelType)
	if !ok {
		return "", nil, fmt.Errorf("embeddings: EmbeddingGemma bundle has no %q weights", modelType)
	}
	modelBytes, err := bundle.ReadSection(modelSection)
	if err != nil {
		return "", nil, err
	}
	info, err := ParseTFLiteModelInfo(modelBytes)
	if err != nil {
		return "", nil, fmt.Errorf("embeddings: parse %s: %w", modelType, err)
	}
	if len(info.ExternalWeights) != 1 {
		return "", nil, fmt.Errorf("embeddings: %s references %d external weight files, want 1", modelType, len(info.ExternalWeights))
	}
	weights := info.ExternalWeights[0]
	if weights.GroupName == "" {
		return "", nil, fmt.Errorf("embeddings: %s external weights have no group name", modelType)
	}
	if weights.Bytes != uint64(weightsSection.Size()) {
		return "", nil, fmt.Errorf("embeddings: %s needs %d weight bytes but the bundle has %d", modelType, weights.Bytes, weightsSection.Size())
	}
	modelPath := filepath.Join(dir, fileName)
	if err := writeSectionIfNeeded(bundle, modelSection, modelPath); err != nil {
		return "", nil, err
	}
	if err := writeSectionIfNeeded(bundle, weightsSection, filepath.Join(dir, weights.GroupName)); err != nil {
		return "", nil, err
	}
	return modelPath, info, nil
}

// embeddingGemmaQueryPrompt is the instruction EmbeddingGemma was trained to
// see in front of a search query. Documents get no instruction, which is what
// makes the model asymmetric.
const embeddingGemmaQueryPrompt = "task: search result | query: "

// embedLocked tokenizes, embeds each token, runs the transformer and
// L2-normalizes the result. The caller holds m.mu and m.ready is true.
func (m *EmbeddingGemmaModel) embedLocked(ctx context.Context, text string, query bool) ([]float32, error) {
	if query {
		text = embeddingGemmaQueryPrompt + text
	}
	tokenIDs := m.tokenizer.EncodeDocument(text)
	if len(tokenIDs) > m.encoderSequence {
		// Keep BOS and make the cut-off document end on EOS, like a full one.
		tokenIDs = tokenIDs[:m.encoderSequence]
		if m.tokenizer.eosID >= 0 {
			tokenIDs[len(tokenIDs)-1] = m.tokenizer.eosID
		}
	}

	width := m.embeddingWidth
	encoder := m.encoderFor(len(tokenIDs))
	embeddings := make([]float32, encoder.sequence*width)
	for i, tokenID := range tokenIDs {
		outputs, err := m.embedder.Run(ctx,
			litert.Inputs{m.embedderSignature.Inputs[0].Name: []int32{tokenID}},
			litert.WithSignature(m.embedderSignature.Key),
		)
		if err != nil {
			return nil, fmt.Errorf("embeddings: EmbeddingGemma token %d: %w", i, err)
		}
		vector, err := outputs.FirstSlice[float32]()
		if err != nil {
			return nil, fmt.Errorf("embeddings: EmbeddingGemma token %d: %w", i, err)
		}
		if len(vector) != width {
			return nil, fmt.Errorf("embeddings: EmbeddingGemma token %d has %d dims, want %d", i, len(vector), width)
		}
		copy(embeddings[i*width:], vector)
	}

	inputMask := make([]float32, encoder.sequence)
	for i := range tokenIDs {
		inputMask[i] = 1
	}
	outputs, err := m.encoder.Run(ctx, litert.Inputs{
		encoder.signature.Inputs[0].Name: embeddings,
		encoder.signature.Inputs[1].Name: inputMask,
	}, litert.WithSignature(encoder.signature.Key))
	if err != nil {
		return nil, fmt.Errorf("embeddings: EmbeddingGemma text encoder: %w", err)
	}
	encoding, err := outputs.FirstSlice[float32]()
	if err != nil {
		return nil, fmt.Errorf("embeddings: EmbeddingGemma text encoder: %w", err)
	}
	return tensor.L2Normalize(encoding), nil
}

// IsLitertLMBundleSource reports whether source names a .litertlm bundle,
// either a local path or an http(s) URL, so main.go can pick the right runtime.
func IsLitertLMBundleSource(source string) bool {
	if source == "" {
		return false
	}
	_, base := describeModelSource(source)
	return strings.EqualFold(filepath.Ext(base), ".litertlm")
}

// describeModelSource splits a model source into "remote?" and its file name.
func describeModelSource(source string) (remote bool, base string) {
	parsed, err := url.Parse(source)
	if err == nil && (parsed.Scheme == "http" || parsed.Scheme == "https") {
		return true, path.Base(parsed.Path)
	}
	return false, filepath.Base(source)
}

// firstTFLiteSignature returns a model's only signature, or its first one.
func firstTFLiteSignature(info *TFLiteModelInfo) (TFLiteSignature, error) {
	if len(info.Signatures) == 0 {
		return TFLiteSignature{}, errors.New("model has no signatures")
	}
	return info.Signatures[0], nil
}

// encoderLength is one "encoder_1xN" signature of the text encoder.
type encoderLength struct {
	signature TFLiteSignature
	sequence  int
}

// encoderFor returns the shortest encoder signature that holds tokens.
// tokens never exceeds the longest one: embedLocked cuts documents there.
func (m *EmbeddingGemmaModel) encoderFor(tokens int) encoderLength {
	for _, length := range m.encoderLengths {
		if length.sequence >= tokens {
			return length
		}
	}
	return m.encoderLengths[len(m.encoderLengths)-1]
}

// selectEncoderSignatures returns the "encoder_1xN" signatures up to
// maxSequence, shortest first, and the embedding width they take.
func selectEncoderSignatures(info *TFLiteModelInfo, maxSequence int) ([]encoderLength, int, error) {
	var (
		lengths []encoderLength
		width   int
	)
	for _, signature := range info.Signatures {
		if len(signature.Inputs) < 2 {
			continue
		}
		shape := signature.Inputs[0].Shape
		if len(shape) != 3 || shape[0] != 1 {
			continue
		}
		sequence := int(shape[1])
		signatureWidth := int(shape[2])
		if sequence <= 0 || signatureWidth <= 0 || sequence > maxSequence {
			continue
		}
		if width != 0 && signatureWidth != width {
			return nil, 0, fmt.Errorf("embeddings: EmbeddingGemma encoder signatures disagree on width (%d vs %d)", width, signatureWidth)
		}
		width = signatureWidth
		lengths = append(lengths, encoderLength{signature: signature, sequence: sequence})
	}
	if len(lengths) == 0 {
		return nil, 0, fmt.Errorf("embeddings: EmbeddingGemma text encoder has no signature up to %d tokens", maxSequence)
	}
	// slices.SortFunc sorts in place with a comparison func (negative: a
	// first). Shortest first is what encoderFor's linear scan relies on.
	slices.SortFunc(lengths, func(a, b encoderLength) int { return a.sequence - b.sequence })
	return lengths, width, nil
}

// lastShapeDim returns the last dimension of a shape (0 when unknown).
func lastShapeDim(shape []int32) int {
	if len(shape) == 0 {
		return 0
	}
	return int(shape[len(shape)-1])
}

// writeSectionIfNeeded streams a bundle section to destination unless a file
// of the expected size is already there.
func writeSectionIfNeeded(bundle *LitertLMBundle, section LitertLMSection, destination string) error {
	if info, err := os.Stat(destination); err == nil && info.Size() == section.Size() {
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(destination), 0o755); err != nil {
		return err
	}
	file, err := createPartFile(destination)
	if err != nil {
		return err
	}
	temporary := file.Name()
	writeErr := bundle.WriteSection(file, section)
	closeErr := file.Close()
	if writeErr != nil {
		os.Remove(temporary)
		return writeErr
	}
	if closeErr != nil {
		os.Remove(temporary)
		return closeErr
	}
	return os.Rename(temporary, destination)
}

// downloadToFile fetches url into destination, reporting bytes as they
// arrive. It writes a private .part file and renames it into place, so a half
// download never looks complete (see createPartFile).
func downloadToFile(ctx context.Context, rawURL, destination string, emit func(Progress)) error {
	if err := os.MkdirAll(filepath.Dir(destination), 0o755); err != nil {
		return err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return err
	}
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		return fmt.Errorf("embeddings: download %s: %w", rawURL, err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("embeddings: download %s: %s", rawURL, response.Status)
	}
	file, err := createPartFile(destination)
	if err != nil {
		return err
	}
	temporary := file.Name()
	body := &progressBody{
		ReadCloser: response.Body,
		file:       filepath.Base(destination),
		total:      response.ContentLength,
		emit: func(file string, read, total int64) {
			emit(Progress{Phase: PhaseDownloading, File: file, Bytes: read, Total: total})
		},
	}
	_, copyErr := io.Copy(file, body)
	closeErr := file.Close()
	if copyErr != nil {
		os.Remove(temporary)
		return copyErr
	}
	if closeErr != nil {
		os.Remove(temporary)
		return closeErr
	}
	return os.Rename(temporary, destination)
}

// createPartFile opens a new, uniquely named temporary file next to
// destination. Models live in a folder other apps share (SharedModelsDir), so
// two processes may write the same model at once: a fixed "name.part" would
// let them truncate and interleave each other's bytes. With one file each,
// both finish whole and the second os.Rename just replaces identical bytes,
// because a rename within one folder is atomic.
func createPartFile(destination string) (*os.File, error) {
	// CreateTemp swaps the "*" for a random string.
	return os.CreateTemp(filepath.Dir(destination), filepath.Base(destination)+".*.part")
}
