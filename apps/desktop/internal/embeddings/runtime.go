// Package embeddings runs local text-embedding models on Google's LiteRT
// runtime (the successor to TensorFlow Lite) through litert-go. The native
// libLiteRt shared library is loaded at runtime, not linked at build time:
// litert-go calls it through purego, so the build still needs no cgo.
//
// Ported from Tangerine (apps/wails-desktop/internal/embeddings). The pieces:
//
//	EmbeddingModelManager  catalog, downloads, the active model (model_manager.go)
//	EmbeddingGemmaModel    a .litertlm bundle: tokenizer + embedder + encoder
//	LiteRTRuntime          one plain .tflite model
//	Service                the only type bound to the WebView (service.go)
//	Indexer                keeps store_embedding_chunks in step with the rows (indexer.go)
package embeddings

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/vladimirvivien/litert-go/pkg/libfetch"
	"github.com/vladimirvivien/litert-go/pkg/litert"
	"github.com/vladimirvivien/litert-go/pkg/loader"
	"github.com/vladimirvivien/litert-go/pkg/tensor"
)

// ModelEnvVar names an extra model source for development: a local .tflite
// file, or a .litertlm EmbeddingGemma bundle (local path or http URL). When
// set, main.go puts it first in the catalog as "Custom model".
const ModelEnvVar = "CRAVFTED_EMBEDDING_MODEL"

// ProgressEvent fires while the LiteRT runtime is staged. Payload: Progress.
// main.go registers it with application.RegisterEvent and forwards it to the
// WebView, so the UI can tell a runtime download apart from slow inference.
const ProgressEvent = "embeddings:runtime"

// Progress phases. Downloading is the slow one; checking covers the release
// listing and checksum of already staged files (seconds at most).
const (
	PhaseChecking    = "checking"
	PhaseDownloading = "downloading"
	PhaseReady       = "ready"
	PhaseFailed      = "failed"
)

// Progress is ProgressEvent's payload. Bytes/Total are 0 while unknown; when
// Total is set the UI can render a real percentage.
type Progress struct {
	Phase string `json:"phase"`
	File  string `json:"file,omitempty"`
	Bytes int64  `json:"bytes"`
	Total int64  `json:"total"`
}

// RuntimeOptions configures a LiteRTRuntime.
type RuntimeOptions struct {
	// ModelPath is the .tflite file to compile.
	ModelPath string
	// Threads caps LiteRT's CPU (XNNPACK) thread pool; 0 lets LiteRT choose.
	Threads int
	// LibDir is the directory holding libLiteRt. Empty means: LITERT_LIB if
	// set, otherwise the downloaded runtime in CacheDir.
	LibDir string
	// CacheDir stages the downloaded LiteRT libraries. Empty uses litert-go's
	// default: os.UserCacheDir()/litert-go/lib/<version>/<platform>
	// (~/.cache/litert-go on Linux), which every app on the machine shares.
	CacheDir string
	// Logf receives libfetch's own lines ("libLiteRt.so: downloading").
	// Empty discards them; OnProgress is the structured alternative.
	Logf func(format string, args ...any)
	// OnProgress receives download updates. It is called from the goroutine
	// doing the download; a Wails Event.Emit is safe to call there.
	OnProgress func(Progress)
}

// LiteRTRuntime is a lazily opened LiteRT embedding model. It satisfies
// EmbeddingRuntime without saying so anywhere: in Go an interface is
// satisfied implicitly, by having the methods, not by a declaration.
type LiteRTRuntime struct {
	opts RuntimeOptions

	// mu guards engine and closed, and is held for a whole open or
	// inference: one Engine runs one call at a time, which keeps LiteRT's
	// shape state simple. Close takes mu as well, so it waits for a call in
	// flight instead of freeing the engine under it.
	mu     sync.Mutex
	engine *litert.Engine
	closed bool

	// progressMu is separate from mu so Status stays responsive while a
	// long download or inference holds mu.
	progressMu sync.Mutex
	last       Progress
}

// NewLiteRTRuntime prepares a LiteRTRuntime. Nothing is loaded or downloaded until
// Prepare or the first Embed call.
func NewLiteRTRuntime(opts RuntimeOptions) *LiteRTRuntime {
	return &LiteRTRuntime{opts: opts}
}

// Status returns the last progress update. A bound service can expose it for
// UIs that open after the event already fired.
func (r *LiteRTRuntime) Status() Progress {
	r.progressMu.Lock()
	defer r.progressMu.Unlock()
	return r.last
}

// emit records one update and forwards it to OnProgress, when set.
func (r *LiteRTRuntime) emit(p Progress) {
	r.progressMu.Lock()
	r.last = p
	r.progressMu.Unlock()
	if r.opts.OnProgress != nil {
		r.opts.OnProgress(p)
	}
}

// Model names the embeddings in the store. Vectors are stored per model, so
// swapping the .tflite file re-embeds everything without touching the rows.
func (r *LiteRTRuntime) Model() string {
	if r.opts.ModelPath == "" {
		return "litert"
	}
	return "litert:" + filepath.Base(r.opts.ModelPath)
}

// Configured reports whether a .tflite model path was set. Without one the
// runtime can still download, but Embed has nothing to run.
func (r *LiteRTRuntime) Configured() bool {
	return r.opts.ModelPath != ""
}

// Prepare stages the LiteRT shared library without running a model, so the UI
// can download once when the user turns AI features on instead of during the
// first ingest. It is idempotent: a staged runtime is reused.
func (r *LiteRTRuntime) Prepare(ctx context.Context) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.closed {
		return errors.New("embeddings: runtime closed")
	}
	_, err := r.libDirLocked(ctx)
	return err
}

// Embed turns text into a unit-length vector: one LiteRT inference, then L2
// normalization so cosine distance in the store is meaningful.
func (r *LiteRTRuntime) Embed(ctx context.Context, text string) ([]float32, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	engine, err := r.openLocked(ctx)
	if err != nil {
		return nil, err
	}

	sig := engine.DefaultSignature()
	if sig == nil || len(sig.Inputs()) == 0 {
		return nil, errors.New("embeddings: model has no default signature")
	}
	input := sig.Inputs()[0]
	// String-input models embed text directly. Token-id models would need a
	// tokenizer, which this package does not ship yet.
	if input.Type.ElementType != litert.ElementString {
		return nil, fmt.Errorf("embeddings: input %q is %s, want string", input.Name, input.Type.ElementType)
	}

	// Engine.Run is the one-shot path: it allocates buffers per call and
	// accepts plain Go values, including []string for string tensors.
	outputs, err := engine.Run(ctx, litert.Inputs{input.Name: []string{text}})
	if err != nil {
		return nil, fmt.Errorf("embeddings: run: %w", err)
	}
	vector, err := outputs.FirstSlice[float32]()
	if err != nil {
		return nil, fmt.Errorf("embeddings: read output: %w", err)
	}
	return tensor.L2Normalize(vector), nil
}

// EmbedQuery is Embed for a plain .tflite model: there is no tokenizer here,
// so the query-side instruction cannot be applied. The model sees the raw
// text either way.
func (r *LiteRTRuntime) EmbedQuery(ctx context.Context, text string) ([]float32, error) {
	return r.Embed(ctx, text)
}

// Close releases the compiled model. It is safe to call more than once.
func (r *LiteRTRuntime) Close() error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.closed {
		return nil
	}
	r.closed = true
	if r.engine == nil {
		return nil
	}
	err := r.engine.Close()
	r.engine = nil
	return err
}

// openLocked returns the engine, compiling the model on first use. The
// caller holds r.mu.
func (r *LiteRTRuntime) openLocked(ctx context.Context) (*litert.Engine, error) {
	if r.closed {
		return nil, errors.New("embeddings: runtime closed")
	}
	if r.engine != nil {
		return r.engine, nil
	}
	libDir, err := r.libDirLocked(ctx)
	if err != nil {
		return nil, err
	}
	engine, err := litert.Open(ctx, r.opts.ModelPath, openOptions(libDir, r.opts.Threads)...)
	if err != nil {
		return nil, fmt.Errorf("embeddings: open %q: %w", r.opts.ModelPath, err)
	}
	r.engine = engine
	return engine, nil
}

// libDirLocked finds libLiteRt, downloading it once if needed. The caller
// holds r.mu.
func (r *LiteRTRuntime) libDirLocked(ctx context.Context) (string, error) {
	return stageLiteRTLibrary(ctx, r.opts.LibDir, r.opts.CacheDir, r.opts.Logf, r.emit)
}

// stageLiteRTLibrary finds libLiteRt, downloading it once if needed. Both
// runtimes share it: the native library does not depend on the model format.
// libDir wins, then litert-go's LITERT_LIB override, then a staged download.
func stageLiteRTLibrary(ctx context.Context, libDir, cacheDir string, logf func(string, ...any), emit func(Progress)) (string, error) {
	if libDir != "" {
		return libDir, nil
	}
	// loader.EnvVar is litert-go's own "LITERT_LIB" override; honor it before
	// downloading anything.
	if dir := os.Getenv(loader.EnvVar); dir != "" {
		return dir, nil
	}
	// Fetch verifies checksums and reuses an already staged directory, so it
	// is only slow the first time. With no WithDir it stages into litert-go's
	// shared cache, which other apps using litert-go reuse too.
	emit(Progress{Phase: PhaseChecking})
	opts := []libfetch.Option{}
	if cacheDir != "" {
		opts = append(opts, libfetch.WithDir(cacheDir))
	}
	if logf != nil {
		opts = append(opts, libfetch.WithLogf(logf))
	}
	// libfetch has no progress hook, but it downloads through the HTTP client
	// we give it: wrapping the transport counts body bytes and reports them.
	opts = append(opts, libfetch.WithHTTPClient(&http.Client{Transport: progressTransport{
		emit: func(file string, read, total int64) {
			emit(Progress{Phase: PhaseDownloading, File: file, Bytes: read, Total: total})
		},
	}}))
	dir, err := libfetch.Fetch(ctx, libfetch.LatestVersion, opts...)
	if err != nil {
		emit(Progress{Phase: PhaseFailed})
		return "", fmt.Errorf("embeddings: stage LiteRT runtime: %w", err)
	}
	emit(Progress{Phase: PhaseReady})
	return dir, nil
}

// progressTransport wraps the HTTP transport libfetch uses and counts the
// bytes of each runtime library as they are read from the response body.
type progressTransport struct {
	base http.RoundTripper
	emit func(file string, read, total int64)
}

func (t progressTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	base := t.base
	if base == nil {
		base = http.DefaultTransport
	}
	resp, err := base.RoundTrip(req)
	if err != nil || resp == nil || resp.Body == nil {
		return resp, err
	}
	if resp.ContentLength <= 0 || !isRuntimeArtifact(req.URL.Path) {
		return resp, nil
	}
	resp.Body = &progressBody{
		ReadCloser: resp.Body,
		file:       path.Base(req.URL.Path),
		total:      resp.ContentLength,
		emit:       t.emit,
	}
	return resp, nil
}

// isRuntimeArtifact filters out the release listing JSON: only the shared
// libraries and archives are worth reporting bytes for.
func isRuntimeArtifact(urlPath string) bool {
	p := strings.ToLower(urlPath)
	for _, suffix := range []string{".so", ".dylib", ".dll", ".zip", ".tar.gz", ".tgz"} {
		if strings.HasSuffix(p, suffix) {
			return true
		}
	}
	return false
}

// progressBody throttles byte updates to 10/s (plus the final one), so a
// multi-megabyte download does not flood the Wails event bridge.
type progressBody struct {
	io.ReadCloser
	file     string
	total    int64
	read     int64
	lastEmit time.Time
	emit     func(file string, read, total int64)
}

func (b *progressBody) Read(p []byte) (int, error) {
	n, err := b.ReadCloser.Read(p)
	if n > 0 {
		b.read += int64(n)
		now := time.Now()
		if now.Sub(b.lastEmit) >= 100*time.Millisecond || b.read >= b.total {
			b.lastEmit = now
			b.emit(b.file, b.read, b.total)
		}
	}
	return n, err
}

// Compile-time assertions: assigning to the blank identifier `_` keeps no
// value, but the compiler still checks the types, so a method signature that
// drifts fails the build here instead of at the manager's wiring.
var (
	_ EmbeddingRuntime = (*LiteRTRuntime)(nil)
	_ EmbeddingRuntime = (*EmbeddingGemmaModel)(nil)
)
