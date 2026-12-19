package embeddings

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// EmbeddingGemma 2 bundles. All three share the same text tower (verified: the
// tokenizer, embedder and text encoder sections are byte-identical), so they
// also share EmbeddingGemmaModelName as their store key; the larger ones only
// add vision/audio encoders.
const (
	embeddingGemmaText270MURL       = "https://huggingface.co/litert-community/embeddinggemma-2-text-270m-litert-lm/resolve/main/embeddinggemma-2-text-270m.litertlm"
	embeddingGemmaTextVision440MURL = "https://huggingface.co/litert-community/embeddinggemma-2-text-vision-440m-litert-lm/resolve/main/embeddinggemma-2-text-vision-440m.litertlm"
	embeddingGemma740MURL           = "https://huggingface.co/litert-community/embeddinggemma-2-740m-litert-lm/resolve/main/embeddinggemma-2-740m.litertlm"
)

// EmbeddingModelFormat says how a model file runs.
type EmbeddingModelFormat string

const (
	// EmbeddingModelFormatBundle is a LiteRT-LM .litertlm bundle, run by
	// EmbeddingGemmaModel.
	EmbeddingModelFormatBundle EmbeddingModelFormat = "litertlm"
	// EmbeddingModelFormatTFLite is one plain .tflite, run by LiteRTRuntime.
	EmbeddingModelFormatTFLite EmbeddingModelFormat = "tflite"
)

// EmbeddingModelDescriptor is one selectable model: where it comes from and
// what it is called in the UI.
type EmbeddingModelDescriptor struct {
	ID          string
	Name        string
	Description string
	// Source is an http(s) URL or a local file path.
	Source      string
	FileName    string
	ApproxBytes int64
	Format      EmbeddingModelFormat
	// ModelKey is the store key when no runtime is loaded yet ("" = ask the
	// runtime once it is).
	ModelKey string
}

// EmbeddingModelStatus is one catalog entry's state for the UI. The
// `json:"..."` struct tags pick the keys Wails sends to TypeScript.
type EmbeddingModelStatus struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	ApproxBytes int64  `json:"approxBytes"`
	Downloaded  bool   `json:"downloaded"`
	// OnDiskBytes counts the bundle and the models extracted from it.
	OnDiskBytes int64 `json:"onDiskBytes"`
	// Path is where the bundle lives (or would, once downloaded), so the
	// settings page can show it.
	Path string `json:"path"`
	// Removable is false for a model the app did not download (a local path
	// from CRAVFTED_EMBEDDING_MODEL): Delete never touches the user's files.
	Removable bool `json:"removable"`
	Active    bool `json:"active"`
	// SharedWith names other apps that have this model active (from the
	// shared folder's apps/ registry), so deleting it can warn first.
	SharedWith []string `json:"sharedWith"`
}

// EmbeddingModelManagerOptions configures the manager.
type EmbeddingModelManagerOptions struct {
	// Catalog is the selectable set. Empty uses DefaultEmbeddingModelCatalog.
	Catalog []EmbeddingModelDescriptor
	// ModelsDir caches downloaded bundles and extracted .tflite files. Apps
	// pass SharedModelsDir(), so every app on the machine shares one copy.
	ModelsDir string
	// AppName is how this app signs its entry in ModelsDir/apps, which lets
	// other apps warn that a shared model is in use before deleting it.
	AppName string
	// PreferencesPath persists the active model (JSON). Empty does not persist.
	PreferencesPath string
	// SequenceLength is forwarded to EmbeddingGemmaModel.
	SequenceLength int
	// Threads caps LiteRT's CPU thread pool in every runtime it opens; 0
	// lets LiteRT choose (one thread). main.go passes DefaultThreads().
	Threads int
	// LibDir and CacheDir are forwarded to the runtimes' LiteRT staging.
	LibDir   string
	CacheDir string
	Logf     func(format string, args ...any)
	// OnProgress receives download and preparation updates.
	OnProgress func(Progress)
}

// EmbeddingModelManager owns the active embedding runtime: it downloads model
// files, switches between them, and delegates Embed to whichever is active.
// The choice is persisted, so every later session uses the same model until
// the user picks another one.
type EmbeddingModelManager struct {
	opts EmbeddingModelManagerOptions

	// downloadMu serializes downloads and deletes of model files, without
	// blocking inference on the active model: a 400 MB download must not
	// pause indexing. It is held for the whole download, which is fine
	// because nothing else ever waits for it while holding mu.
	downloadMu sync.Mutex

	// mu guards activeID and runtime. It is held only to read or swap them,
	// never across a download or an embed: Embed copies the runtime pointer
	// under mu, unlocks, then runs. Holding mu through a multi-second embed
	// would freeze Models() and the settings page for that long.
	mu       sync.Mutex
	activeID string
	runtime  EmbeddingRuntime

	// progressMu guards last and cancelDownload. It is separate from mu so
	// Status() and CancelDownload answer while a long download is under way.
	progressMu sync.Mutex
	last       Progress
	// cancelDownload stops the download in flight (nil when none).
	cancelDownload context.CancelFunc
}

// NewEmbeddingModelManager builds the manager and restores the active model.
// Nothing is downloaded or compiled here: the runtime is created when the
// model is already on disk, and its engines open on first Prepare or Embed.
func NewEmbeddingModelManager(opts EmbeddingModelManagerOptions) *EmbeddingModelManager {
	if len(opts.Catalog) == 0 {
		opts.Catalog = DefaultEmbeddingModelCatalog()
	}
	manager := &EmbeddingModelManager{opts: opts}
	manager.activeID = manager.loadActiveID()
	if manager.activeID == "" && len(opts.Catalog) > 0 {
		manager.activeID = opts.Catalog[0].ID
	}
	if opts.ModelsDir != "" {
		sweepPartFiles(opts.ModelsDir, 24*time.Hour)
		_ = recordModelUse(opts.ModelsDir, opts.AppName, manager.activeID)
	}
	if descriptor, ok := manager.descriptor(manager.activeID); ok && manager.downloaded(descriptor) {
		if runtime, err := manager.newRuntime(descriptor); err == nil {
			manager.runtime = runtime
		}
	}
	return manager
}

// DefaultEmbeddingModelCatalog is the built-in model list: the text-only,
// text+vision and multimodal EmbeddingGemma 2 bundles.
func DefaultEmbeddingModelCatalog() []EmbeddingModelDescriptor {
	return []EmbeddingModelDescriptor{
		{
			ID:          "embeddinggemma-2-text-270m",
			Name:        "EmbeddingGemma 2 Text 270M",
			Description: "Text only, the smallest and fastest. Enough for library search.",
			Source:      embeddingGemmaText270MURL,
			FileName:    "embeddinggemma-2-text-270m.litertlm",
			ApproxBytes: 164626432,
			Format:      EmbeddingModelFormatBundle,
			ModelKey:    EmbeddingGemmaModelName,
		},
		{
			ID:          "embeddinggemma-2-text-vision-440m",
			Name:        "EmbeddingGemma 2 Text + Vision 440M",
			Description: "Same text tower, plus a vision encoder for screenshots and diagrams.",
			Source:      embeddingGemmaTextVision440MURL,
			FileName:    "embeddinggemma-2-text-vision-440m.litertlm",
			ApproxBytes: 387710976,
			Format:      EmbeddingModelFormatBundle,
			ModelKey:    EmbeddingGemmaModelName,
		},
		{
			ID:          "embeddinggemma-2-740m",
			Name:        "EmbeddingGemma 2 Multimodal 740M",
			Description: "Text, images, video and audio. The extra encoders only matter for non-text input.",
			Source:      embeddingGemma740MURL,
			FileName:    "embeddinggemma-2-740m.litertlm",
			ApproxBytes: 484622336,
			Format:      EmbeddingModelFormatBundle,
			ModelKey:    EmbeddingGemmaModelName,
		},
	}
}

// CustomEmbeddingModelDescriptor wraps CRAVFTED_EMBEDDING_MODEL as an extra
// catalog entry, so a developer can point the app at any bundle or .tflite.
func CustomEmbeddingModelDescriptor(source string) EmbeddingModelDescriptor {
	_, base := describeModelSource(source)
	format := EmbeddingModelFormatBundle
	if strings.EqualFold(filepath.Ext(base), ".tflite") {
		format = EmbeddingModelFormatTFLite
	}
	return EmbeddingModelDescriptor{
		ID:          "custom",
		Name:        "Custom model",
		Description: "From " + ModelEnvVar + ": " + source,
		Source:      source,
		FileName:    base,
		Format:      format,
	}
}

// Models lists the catalog with download and active state.
func (m *EmbeddingModelManager) Models() ([]EmbeddingModelStatus, error) {
	// Only the active id is read under mu; the disk checks below run
	// without it.
	active := m.ActiveModel()
	models := make([]EmbeddingModelStatus, 0, len(m.opts.Catalog))
	for _, descriptor := range m.opts.Catalog {
		remote, _ := describeModelSource(descriptor.Source)
		status := EmbeddingModelStatus{
			ID:          descriptor.ID,
			Name:        descriptor.Name,
			Description: descriptor.Description,
			ApproxBytes: descriptor.ApproxBytes,
			Path:        m.localPath(descriptor),
			Removable:   remote,
			Active:      descriptor.ID == active,
			SharedWith:  otherModelUsers(m.opts.ModelsDir, m.opts.AppName, descriptor.ID),
		}
		if info, err := os.Stat(status.Path); err == nil && info.Size() > 0 {
			status.Downloaded = true
			status.OnDiskBytes = info.Size() + dirSize(m.extractDir(descriptor))
		}
		models = append(models, status)
	}
	return models, nil
}

// ActiveModel is the id of the model used for every session.
func (m *EmbeddingModelManager) ActiveModel() string {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.activeID
}

// DownloadModel fetches one model into ModelsDir. It is idempotent and only
// applies to remote sources; a local path is already "downloaded".
func (m *EmbeddingModelManager) DownloadModel(ctx context.Context, id string) error {
	descriptor, ok := m.descriptor(id)
	if !ok {
		return fmt.Errorf("embeddings: unknown model %q", id)
	}
	remote, _ := describeModelSource(descriptor.Source)
	if !remote {
		return nil
	}
	if m.opts.ModelsDir == "" {
		return errors.New("embeddings: downloading a model needs a models directory")
	}
	// One download at a time, but inference keeps running: downloadMu is
	// separate from mu on purpose.
	m.downloadMu.Lock()
	defer m.downloadMu.Unlock()
	destination := filepath.Join(m.opts.ModelsDir, descriptor.FileName)
	if info, err := os.Stat(destination); err == nil && info.Size() > 0 {
		return nil
	}
	// A cancellable context for just this download, so CancelDownload can
	// stop it. downloadToFile removes its part file when it fails.
	ctx, cancel := context.WithCancel(ctx)
	m.progressMu.Lock()
	m.cancelDownload = cancel
	m.progressMu.Unlock()
	defer func() {
		m.progressMu.Lock()
		m.cancelDownload = nil
		m.progressMu.Unlock()
		cancel()
	}()
	err := downloadToFile(ctx, descriptor.Source, destination, m.emit)
	if ctx.Err() != nil {
		// Cancelled: say so, instead of leaving "downloading 40%" or a
		// "failed" the user didn't cause.
		m.emit(Progress{Phase: "cancelled", File: descriptor.FileName})
		return context.Canceled
	}
	return err
}

// CancelDownload stops the download in flight, if any.
func (m *EmbeddingModelManager) CancelDownload() {
	m.progressMu.Lock()
	cancel := m.cancelDownload
	m.progressMu.Unlock()
	if cancel != nil {
		cancel()
	}
}

// SelectModel makes id the active model and persists the choice. The model
// must already be downloaded; SelectModel never fetches implicitly.
func (m *EmbeddingModelManager) SelectModel(ctx context.Context, id string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	descriptor, ok := m.descriptor(id)
	if !ok {
		return fmt.Errorf("embeddings: unknown model %q", id)
	}
	if !m.downloaded(descriptor) {
		return fmt.Errorf("embeddings: model %q is not downloaded yet", id)
	}
	if m.activeID == id && m.runtime != nil {
		return nil
	}
	runtime, err := m.newRuntime(descriptor)
	if err != nil {
		return err
	}
	previous := m.runtime
	m.runtime = runtime
	m.activeID = id
	if previous != nil {
		_ = previous.Close()
	}
	_ = recordModelUse(m.opts.ModelsDir, m.opts.AppName, id)
	return m.saveActiveID(id)
}

// Prepare downloads the active model when needed and stages its runtime, so
// the first embed does not pay for it. Idempotent.
func (m *EmbeddingModelManager) Prepare(ctx context.Context) error {
	if err := m.ensureActiveRuntime(ctx); err != nil {
		return err
	}
	m.mu.Lock()
	runtime := m.runtime
	m.mu.Unlock()
	if runtime == nil {
		return errors.New("embeddings: no active model")
	}
	return runtime.Prepare(ctx)
}

// Embed delegates to the active runtime and cuts the vector to Dims. Without
// a downloaded active model it returns ErrNotReady, which the indexer treats
// as "nothing to do yet", not a failure.
func (m *EmbeddingModelManager) Embed(ctx context.Context, text string) ([]float32, error) {
	runtime := m.activeRuntime()
	if runtime == nil {
		return nil, ErrNotReady
	}
	// No manager lock while embedding: the runtime has its own mutex, and
	// Close waits for an in-flight Embed, so the pointer stays valid.
	vector, err := runtime.Embed(ctx, text)
	if err != nil {
		return nil, err
	}
	return truncate(vector, Dims), nil
}

// EmbedQuery delegates a search query to the active runtime, same as Embed:
// the runtime knows whether its model wants a query-side prompt.
func (m *EmbeddingModelManager) EmbedQuery(ctx context.Context, text string) ([]float32, error) {
	runtime := m.activeRuntime()
	if runtime == nil {
		return nil, ErrNotReady
	}
	vector, err := runtime.EmbedQuery(ctx, text)
	if err != nil {
		return nil, err
	}
	return truncate(vector, Dims), nil
}

// ChunkDocument delegates to the active runtime when it can chunk (see
// chunker in chunk.go); otherwise the document goes back whole. Like Embed,
// it holds no manager lock while the runtime works.
func (m *EmbeddingModelManager) ChunkDocument(ctx context.Context, prefix, body string) []string {
	if runtime, ok := m.activeRuntime().(chunker); ok {
		return runtime.ChunkDocument(ctx, prefix, body)
	}
	return []string{prefix + body}
}

// Model names the active embedding space in the store ("" when unknown).
func (m *EmbeddingModelManager) Model() string {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.runtime != nil {
		return m.runtime.Model()
	}
	if descriptor, ok := m.descriptor(m.activeID); ok {
		return descriptor.ModelKey
	}
	return ""
}

// Configured reports whether a model is selected.
func (m *EmbeddingModelManager) Configured() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.activeID != ""
}

// Status returns the last progress update.
func (m *EmbeddingModelManager) Status() Progress {
	m.progressMu.Lock()
	defer m.progressMu.Unlock()
	return m.last
}

// Close releases the active runtime.
func (m *EmbeddingModelManager) Close() error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.runtime == nil {
		return nil
	}
	err := m.runtime.Close()
	m.runtime = nil
	return err
}

// emit records one update and forwards it to OnProgress, when set.
func (m *EmbeddingModelManager) emit(p Progress) {
	m.progressMu.Lock()
	m.last = p
	m.progressMu.Unlock()
	if m.opts.OnProgress != nil {
		m.opts.OnProgress(p)
	}
}

// activeRuntime returns the active model's runtime, creating it when the
// file has appeared since: another app sharing ModelsDir may have downloaded
// it while this one was running. nil means "not downloaded yet".
//
// It holds mu only for a stat and a struct allocation (newRuntime loads
// nothing; engines open on the first Prepare or Embed), so it stays brief.
func (m *EmbeddingModelManager) activeRuntime() EmbeddingRuntime {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.runtime != nil {
		return m.runtime
	}
	descriptor, ok := m.descriptor(m.activeID)
	if !ok || !m.downloaded(descriptor) {
		return nil
	}
	if runtime, err := m.newRuntime(descriptor); err == nil {
		m.runtime = runtime
	}
	return m.runtime
}

// ensureActiveRuntime downloads the active model if needed and creates its
// runtime, without holding mu across the download.
func (m *EmbeddingModelManager) ensureActiveRuntime(ctx context.Context) error {
	m.mu.Lock()
	id := m.activeID
	hasRuntime := m.runtime != nil
	m.mu.Unlock()
	if id == "" {
		return errors.New("embeddings: no active model")
	}
	descriptor, ok := m.descriptor(id)
	if !ok {
		return fmt.Errorf("embeddings: unknown active model %q", id)
	}
	if !m.downloaded(descriptor) {
		if err := m.DownloadModel(ctx, id); err != nil {
			return err
		}
	}
	if hasRuntime {
		return nil
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.runtime != nil || m.activeID != id {
		return nil
	}
	runtime, err := m.newRuntime(descriptor)
	if err != nil {
		return err
	}
	m.runtime = runtime
	return nil
}

// newRuntime builds the runtime for descriptor, pointing it at the local file.
func (m *EmbeddingModelManager) newRuntime(descriptor EmbeddingModelDescriptor) (EmbeddingRuntime, error) {
	source := m.localPath(descriptor)
	if descriptor.Format == EmbeddingModelFormatTFLite {
		return NewLiteRTRuntime(RuntimeOptions{
			ModelPath:  source,
			Threads:    m.opts.Threads,
			LibDir:     m.opts.LibDir,
			CacheDir:   m.opts.CacheDir,
			Logf:       m.opts.Logf,
			OnProgress: m.emit,
		}), nil
	}
	return NewEmbeddingGemmaModel(EmbeddingGemmaOptions{
		ModelSource:    source,
		WorkDir:        m.opts.ModelsDir,
		SequenceLength: m.opts.SequenceLength,
		Threads:        m.opts.Threads,
		LibDir:         m.opts.LibDir,
		CacheDir:       m.opts.CacheDir,
		Logf:           m.opts.Logf,
		OnProgress:     m.emit,
	}), nil
}

// localPath is where descriptor's file lives locally: the downloaded copy for
// remote sources, the path itself for local ones.
func (m *EmbeddingModelManager) localPath(descriptor EmbeddingModelDescriptor) string {
	if remote, _ := describeModelSource(descriptor.Source); remote {
		return filepath.Join(m.opts.ModelsDir, descriptor.FileName)
	}
	return descriptor.Source
}

// downloaded reports whether descriptor's file exists with content.
func (m *EmbeddingModelManager) downloaded(descriptor EmbeddingModelDescriptor) bool {
	info, err := os.Stat(m.localPath(descriptor))
	return err == nil && info.Size() > 0
}

// descriptor finds a catalog entry by id.
func (m *EmbeddingModelManager) descriptor(id string) (EmbeddingModelDescriptor, bool) {
	for _, descriptor := range m.opts.Catalog {
		if descriptor.ID == id {
			return descriptor, true
		}
	}
	return EmbeddingModelDescriptor{}, false
}

// embeddingModelPreferences is the on-disk shape of the persisted choice.
type embeddingModelPreferences struct {
	ActiveModel string `json:"activeModel"`
}

// loadActiveID reads the persisted model id ("" when none or unreadable).
func (m *EmbeddingModelManager) loadActiveID() string {
	if m.opts.PreferencesPath == "" {
		return ""
	}
	raw, err := os.ReadFile(m.opts.PreferencesPath)
	if err != nil {
		return ""
	}
	var preferences embeddingModelPreferences
	if err := json.Unmarshal(raw, &preferences); err != nil {
		return ""
	}
	return preferences.ActiveModel
}

// saveActiveID persists the choice atomically (write, then rename).
func (m *EmbeddingModelManager) saveActiveID(id string) error {
	if m.opts.PreferencesPath == "" {
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(m.opts.PreferencesPath), 0o755); err != nil {
		return err
	}
	raw, err := json.MarshalIndent(embeddingModelPreferences{ActiveModel: id}, "", "  ")
	if err != nil {
		return err
	}
	temporary := m.opts.PreferencesPath + ".part"
	if err := os.WriteFile(temporary, append(raw, '\n'), 0o644); err != nil {
		return err
	}
	return os.Rename(temporary, m.opts.PreferencesPath)
}
