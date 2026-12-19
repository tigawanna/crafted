package embeddings

import (
	"context"
	"os"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/tigawanna/crafted/apps/desktop/internal/reveal"
)

// EmbeddingRuntime is one usable local embedding backend: LiteRTRuntime runs
// a single .tflite model, EmbeddingGemmaModel runs a .litertlm bundle. The
// EmbeddingModelManager holds whichever is active behind this interface.
type EmbeddingRuntime interface {
	Model() string
	Configured() bool
	Prepare(ctx context.Context) error
	Embed(ctx context.Context, text string) ([]float32, error)
	// EmbedQuery embeds search-query text: same space, query-side prompt.
	EmbedQuery(ctx context.Context, text string) ([]float32, error)
	Status() Progress
	Close() error
}

// Service is the WebView's handle on local embeddings: the Settings →
// Embeddings page and semantic search. Wails binds every exported method of
// a registered service and generates a TypeScript function for it, so this
// wrapper is what limits the surface: the manager's Embed and Close, and
// the indexer's Start and Stop, stay out of reach of the frontend.
type Service struct {
	models  *EmbeddingModelManager
	indexer *Indexer

	// searchMu guards cancelSearch, the cancel func of the search in
	// flight. A new search cancels the previous one, so fast typing never
	// queues up embeds; the lock is held only to swap the func.
	searchMu     sync.Mutex
	cancelSearch context.CancelFunc
}

// NewService wraps the manager and indexer for application.NewService.
func NewService(models *EmbeddingModelManager, indexer *Indexer) *Service {
	return &Service{models: models, indexer: indexer}
}

// ServiceStartup is a Wails lifecycle hook: it starts the indexer goroutine
// once the app runs.
func (s *Service) ServiceStartup(_ context.Context, _ application.ServiceOptions) error {
	s.indexer.Start()
	return nil
}

// ServiceShutdown is the Wails hook for app exit. Stop first (it waits for
// the indexer goroutine, which may be mid-embed), then free the model.
func (s *Service) ServiceShutdown() error {
	s.indexer.Stop()
	return s.models.Close()
}

// Status reports the latest download or preparation progress. The page calls
// it when it opens, to catch work that started before it subscribed.
func (s *Service) Status() Progress { return s.models.Status() }

// Models lists every catalog model with its path, size and state.
func (s *Service) Models() ([]EmbeddingModelStatus, error) { return s.models.Models() }

// ModelsDir is the folder downloaded models live in.
func (s *Service) ModelsDir() string { return s.models.ModelsDir() }

// ActiveModel is the id of the model in use.
func (s *Service) ActiveModel() string { return s.models.ActiveModel() }

// Ready reports whether the active model is downloaded, so search can run.
func (s *Service) Ready() bool { return s.models.Ready() }

// DownloadModel fetches one catalog model. Progress arrives through
// ProgressEvent; the call returns when the file is complete. No request
// context: a bound method has none, and a cold download takes minutes.
func (s *Service) DownloadModel(id string) error {
	if err := s.models.DownloadModel(context.Background(), id); err != nil {
		return err
	}
	// The first download of the active model: load it and index the
	// library, so search works without another click.
	if id == s.models.ActiveModel() && !s.models.Ready() {
		if err := s.models.Prepare(context.Background()); err != nil {
			return err
		}
		s.indexer.Reindex()
	}
	return nil
}

// SelectModel makes a downloaded model the active one. A model from another
// family embeds into a different space, so the indexer re-embeds everything
// right away; the EmbeddingGemma 2 bundles share one text encoder (and one
// store key), so switching between them keeps the index as it is.
func (s *Service) SelectModel(id string) error {
	before := s.models.Model()
	if err := s.models.SelectModel(context.Background(), id); err != nil {
		return err
	}
	if s.models.Model() != before {
		s.indexer.Reindex()
	}
	return nil
}

// DeleteModel removes a downloaded model from disk, for every app sharing it.
func (s *Service) DeleteModel(id string) error { return s.models.DeleteModel(id) }

// RevealModel opens the system file manager on a model: the bundle selected
// when it is downloaded, otherwise the shared models folder.
func (s *Service) RevealModel(id string) error {
	path := s.models.revealPath(id)
	if err := os.MkdirAll(s.models.ModelsDir(), 0o755); err != nil {
		return err
	}
	return reveal.Path(path)
}

// Prepare stages the LiteRT runtime and loads the active model, so the first
// search doesn't pay for it.
func (s *Service) Prepare() error { return s.models.Prepare(context.Background()) }

// IndexStatus reports the indexer's progress and last full run.
func (s *Service) IndexStatus() IndexStatus { return s.indexer.Status() }

// IndexHistory lists the indexer's recent passes, newest first.
func (s *Service) IndexHistory() []IndexRun { return s.indexer.History() }

// CancelIndexing stops the index pass in flight.
func (s *Service) CancelIndexing() { s.indexer.Cancel() }

// PauseIndexing stops the pass in flight and holds background indexing for
// the given minutes (0 resumes now); a catch-up pass runs when it ends.
func (s *Service) PauseIndexing(minutes int) {
	s.indexer.Pause(time.Duration(minutes) * time.Minute)
}

// ResumeIndexing ends a pause early.
func (s *Service) ResumeIndexing() { s.indexer.Resume() }

// CancelDownload stops the model download in flight; its part file is
// removed and a later Download starts over.
func (s *Service) CancelDownload() { s.models.CancelDownload() }

// Reindex re-embeds every row now (the page's button).
func (s *Service) Reindex() { s.indexer.Reindex() }

// Settings returns the user's embedding settings: on/off, cool-down and how
// many cores an embed may use.
func (s *Service) Settings() EmbeddingSettings { return s.indexer.Settings() }

// SetSettings saves new embedding settings and applies them: the model
// manager gets the new thread count (it reopens the model on the next embed),
// and the indexer the rest.
func (s *Service) SetSettings(settings EmbeddingSettings) (EmbeddingSettings, error) {
	settings = settings.normalized()
	s.models.SetThreads(ThreadsFor(settings.Cores))
	if err := s.indexer.SetSettings(settings); err != nil {
		return s.indexer.Settings(), err
	}
	return settings, nil
}

// CoreThreads reports how many threads each core mode means on this machine,
// so the page can say "4 of 8" rather than just "balanced".
func (s *Service) CoreThreads() map[CoreMode]int {
	return map[CoreMode]int{CoresBalanced: ThreadsFor(CoresBalanced), CoresAll: ThreadsFor(CoresAll)}
}

// Counts returns how many rows of each searchable collection have a vector
// for the active model, next to how many rows there are.
func (s *Service) Counts() ([]CollectionCount, error) {
	return s.indexer.counts(context.Background())
}

// DeleteEmbeddings drops every stored vector. The next pass rebuilds them.
func (s *Service) DeleteEmbeddings() error {
	return s.indexer.forgetAll(context.Background())
}

// StoredVectors pages through the vectors the indexer has written, for the
// Stored vectors tab. Wails turns this exported method into a TypeScript
// function taking a StoredVectorQuery object.
func (s *Service) StoredVectors(query StoredVectorQuery) (StoredVectorPage, error) {
	return s.indexer.storedVectors(context.Background(), query)
}

// StoredVectorModels lists the model keys that have vectors, with counts.
func (s *Service) StoredVectorModels() ([]StoredVectorModel, error) {
	return s.indexer.storedModels(context.Background())
}

// PurgeStoredVectors deletes one model key's vectors (and rebuilds them if
// it is the active model).
func (s *Service) PurgeStoredVectors(model string) error {
	return s.indexer.purgeModel(context.Background(), model)
}

// Search finds the rows nearest in meaning to query, nearest first, in the
// given collections ([] searches every searchable one). A newer call cancels
// this one, which then returns context.Canceled; the frontend ignores
// results of old queries.
func (s *Service) Search(query string, limit int, collections []string) ([]SearchHit, error) {
	// Embedding is off in Settings: no search by meaning, keyword search
	// carries on alone.
	if !s.indexer.Enabled() {
		return nil, nil
	}
	ctx, cancel := context.WithCancel(context.Background())
	s.searchMu.Lock()
	if s.cancelSearch != nil {
		s.cancelSearch() // stop the previous search's embed
	}
	s.cancelSearch = cancel
	s.searchMu.Unlock()
	// The search runs outside searchMu, so the next call can cancel it.
	defer cancel() // releases the context's resources once we return
	return s.indexer.search(ctx, query, limit, collections)
}
