package main

import (
	"fmt"
	"log/slog"
	"path/filepath"

	"github.com/adrg/xdg"
	"github.com/tigawanna/crafted/apps/desktop/internal/buildinfo"
	"github.com/tigawanna/crafted/apps/desktop/internal/embeddings"
	"github.com/tigawanna/crafted/apps/desktop/internal/store"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// newEmbeddings builds the embedding model manager and the indexer over
// storeService. The app and the headless `cravfted mcp` command share it;
// only the app starts the indexer (embeddings.Service.ServiceStartup).
// application.Get() is nil in the headless command, so the progress
// callbacks below simply emit nothing there.
func newEmbeddings(storeService *store.Service, logger *slog.Logger) (*embeddings.EmbeddingModelManager, *embeddings.Indexer) {
	// Local embeddings (docs/desktop.md, Embeddings and search): EmbeddingGemma on LiteRT. The
	// runtime library and the models are downloaded on demand from Settings →
	// Embeddings; nothing native is linked into the binary. The chosen model
	// and the re-index schedule live under $XDG_CONFIG_HOME/CraVfted.
	// Models live in the folder every app on this machine shares (see
	// embeddings.SharedModelsDir), so a model Tangerine downloaded is already
	// here. Copies older versions kept under $XDG_DATA_HOME/CraVfted move in.
	modelsDir, modelsDirErr := embeddings.SharedModelsDir()
	if modelsDirErr != nil {
		modelsDir = filepath.Join(xdg.CacheHome, "litert-models")
	}
	embeddings.AdoptModels(modelsDir, []string{filepath.Join(xdg.DataHome, "CraVfted", "embeddings")}, func(format string, args ...any) {
		logger.Info(fmt.Sprintf(format, args...))
	})
	// The user's Settings → Embeddings choices (on/off, cool-down, cores).
	// The indexer reads the same file; the model manager only needs the core
	// mode, to open the model with the right thread count.
	embeddingPrefsPath := filepath.Join(xdg.ConfigHome, "CraVfted", "embeddings-indexer.json")
	embeddingModels := embeddings.NewEmbeddingModelManager(embeddings.EmbeddingModelManagerOptions{
		Catalog:         embeddingCatalog(),
		ModelsDir:       modelsDir,
		AppName:         buildinfo.Name,
		PreferencesPath: filepath.Join(xdg.ConfigHome, "CraVfted", "embeddings.json"),
		SequenceLength:  embeddingSequenceLength(),
		// Balanced: a quarter of the logical CPUs (1–4 threads); turbo: all
		// of them. Paced passes keep either from running flat out for long.
		// See internal/embeddings/threads.go.
		Threads: embeddings.ThreadsFor(embeddings.LoadEmbeddingSettings(embeddingPrefsPath).Cores),
		OnProgress: func(p embeddings.Progress) {
			if app := application.Get(); app != nil {
				app.Event.Emit(embeddings.ProgressEvent, p)
			}
		},
	})
	// The indexer keeps store_embedding_chunks in step with the rows: on change,
	// every 14 days, and from the page's button. The embeddings service
	// starts it in ServiceStartup and stops it in ServiceShutdown.
	embeddingIndexer := embeddings.NewIndexer(embeddings.IndexerOptions{
		Store:        storeService,
		Models:       embeddingModels,
		SchedulePath: filepath.Join(xdg.ConfigHome, "CraVfted", "embeddings-index.json"),
		PrefsPath:    embeddingPrefsPath,
		Log:          logger,
		OnStatus: func(status embeddings.IndexStatus) {
			if app := application.Get(); app != nil {
				app.Event.Emit(embeddings.IndexEvent, status)
			}
		},
	})
	return embeddingModels, embeddingIndexer
}
