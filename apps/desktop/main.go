package main

import (
	"embed"
	"fmt"
	"os"
	"path/filepath"
	goruntime "runtime"
	"strconv"
	"strings"

	"log"

	"github.com/adrg/xdg"
	"github.com/tigawanna/crafted/apps/desktop/internal/applog"
	"github.com/tigawanna/crafted/apps/desktop/internal/auth"
	"github.com/tigawanna/crafted/apps/desktop/internal/buildinfo"
	"github.com/tigawanna/crafted/apps/desktop/internal/devenv"
	"github.com/tigawanna/crafted/apps/desktop/internal/embeddings"
	"github.com/tigawanna/crafted/apps/desktop/internal/mcpserver"
	"github.com/tigawanna/crafted/apps/desktop/internal/releases"
	"github.com/tigawanna/crafted/apps/desktop/internal/reveal"
	"github.com/tigawanna/crafted/apps/desktop/internal/store"
	"github.com/tigawanna/crafted/apps/desktop/internal/telemetry"
	"github.com/tigawanna/crafted/apps/desktop/internal/updater"
	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// Wails uses Go's `embed` package to embed the frontend files into the binary.
// Any files in the frontend/dist folder will be embedded into the binary and
// made available to the frontend.
// See https://pkg.go.dev/embed for more information.

//go:embed all:frontend/dist
var assets embed.FS

// appIcon is the window and About-box icon. It is rendered from appicon.svg by
// scripts/generate-appicon.mjs; the .ico and .icns come from the same PNG.
// Embedding into a []byte (not embed.FS) gives the file's bytes directly.
//
//go:embed build/appicon.png
var appIcon []byte

func init() {
	// RegisterEvent ties an event name to its payload type. It is optional, but
	// the binding generator reads these and gives the frontend typed events.
	application.RegisterEvent[auth.SessionInfo](auth.ChangedEvent)
	application.RegisterEvent[es.Change](store.ChangedEvent)
	application.RegisterEvent[es.SyncStatus](store.StatusEvent)
	// Model and runtime downloads, and the indexer's progress, for
	// Settings → Embeddings.
	application.RegisterEvent[embeddings.Progress](embeddings.ProgressEvent)
	application.RegisterEvent[embeddings.IndexStatus](embeddings.IndexEvent)
	// CPU/RAM samples and spikes, for the status bar and Settings → Performance.
	application.RegisterEvent[telemetry.Sample](telemetry.SampleEvent)
	application.RegisterEvent[telemetry.Spike](telemetry.SpikeEvent)
}

// main function serves as the application's entry point. It initializes the application, creates a window,
// and starts a goroutine that emits a time-based event every second. It subsequently runs the application and
// logs any error that might occur.
func main() {
	// Logs go to stderr and to $XDG_STATE_HOME/CraVfted/logs/desktop.log
	// (~/.local/state/... on Linux). CRAVFTED_LOG_LEVEL=debug for more.
	logger, _, logFile := applog.Open("CraVfted")
	defer logFile.Close()
	logger.Info("starting "+buildinfo.Name, "version", buildinfo.Version)

	// `wails3 dev` only: apps/desktop/.env can set CRAVFTED_API_URL and friends.
	devenv.Load(".env")
	authConfig := auth.LoadConfig()
	authService := auth.NewService(authConfig, logger)

	// Local data: event-sourced-go on $XDG_DATA_HOME/CraVfted/local.db
	// (~/.local/share/... on Linux), synced with Nest using the desktop session.
	storeService := store.NewService(
		filepath.Join(xdg.DataHome, "CraVfted", "local.db"),
		store.NewHTTPTransport(authConfig.APIBaseURL, func() (string, error) {
			return authService.GetIdToken(false)
		}),
		logger,
	)
	// Only for a custom server the user explicitly lets us forward the
	// sign-in to (Settings → Sync server); otherwise it never leaves for one.
	store.SetIDTokenSource(storeService, func() (string, error) {
		return authService.GetIdToken(false)
	})
	// Background sync only while signed in; managed sync must also be on.
	store.SetSyncGate(storeService, func() bool {
		return authService.Session().Status == auth.StatusAuthenticated
	})
	// And only while Nest allows this user to sync (premium, not overdrawn):
	// asked once per slot, so a refused user never uploads a batch.
	store.SetSyncAccess(storeService, store.NewAccessCheck(authConfig.APIBaseURL, func() (string, error) {
		return authService.GetIdToken(false)
	}))
	// Loopback sign-ins finish without an OS event; bring the window forward,
	// then sync what changed while signed out.
	auth.OnSignedIn(authService, func() {
		focusMainWindow()
		go func() { _, _ = storeService.SyncNow() }()
	})

	// Local embeddings (docs/desktop/04-03): EmbeddingGemma on LiteRT. The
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

	// The app's own health (internal/telemetry): CPU and memory of this
	// process and its WebView every 2 s, spikes with what was running, and
	// agent run traces from the page. History goes to telemetry.db under
	// $XDG_STATE_HOME/CraVfted (not the library: it is about this install),
	// agent traces to agent-runs/*.jsonl beside it. Nothing is uploaded.
	telemetryMonitor := telemetry.NewMonitor(telemetry.Options{
		DBPath:       filepath.Join(xdg.StateHome, "CraVfted", "telemetry.db"),
		RunsDir:      filepath.Join(xdg.StateHome, "CraVfted", "agent-runs"),
		SettingsPath: filepath.Join(xdg.ConfigHome, "CraVfted", "telemetry.json"),
		Log:          logger,
		OnSample: func(sample telemetry.Sample) {
			if app := application.Get(); app != nil {
				app.Event.Emit(telemetry.SampleEvent, sample)
			}
		},
		OnSpike: func(spike telemetry.Spike) {
			if app := application.Get(); app != nil {
				app.Event.Emit(telemetry.SpikeEvent, spike)
			}
		},
	})

	embeddingService := embeddings.NewService(embeddingModels, embeddingIndexer)

	// Versions for the status bar and Settings → About: the running one, the
	// newest on GitHub, and the five before this one (downloaded on request
	// into ~/Downloads/CraVfted/<version>/).
	releasesService := releases.NewReleasesService(releases.Options{
		Repository:     "tigawanna/crafted",
		TagPrefix:      "desktop-v",
		CurrentVersion: buildinfo.Version,
		MatchAsset:     releases.AssetMatcher("cravfted", goruntime.GOOS, goruntime.GOARCH),
		DownloadDir:    filepath.Join(xdg.UserDirs.Download, buildinfo.Name),
		Reveal:         reveal.Path,
	})

	// Create a new Wails application by providing the necessary options.
	// Variables 'Name' and 'Description' are for application metadata.
	// 'Assets' configures the asset server with the 'FS' variable pointing to the frontend files.
	// 'Bind' is a list of Go struct instances. The frontend has access to the methods of these instances.
	// 'Mac' options tailor the application when running an macOS.
	app := application.New(application.Options{
		Name:        "CraVfted",
		Logger:      logger,
		Description: "CraVfted desktop",
		Icon:        appIcon,
		Services: []application.Service{
			application.NewService(authService),
			// Listed after the store: Wails starts services in this order
			// and shuts them down in reverse, so the indexer stops before
			// the database closes under it.
			application.NewService(storeService),
			application.NewService(embeddingService),
			application.NewService(telemetry.NewService(telemetryMonitor)),
			application.NewService(releasesService),
			// Outside agents over MCP (docs/desktop/05-mcp.md): loopback only,
			// off unless CRAVFTED_MCP=1. Last in the list, so it stops first
			// on shutdown, before the store it reads and writes closes.
			application.NewService(mcpserver.NewService(mcpserver.Deps{
				Store:   storeService,
				Search:  embeddingService.Search, // a method value: Search bound to this service
				Version: buildinfo.Version,
				Log:     logger,
			})),
		},
		// Linux and Windows start a new process per deep-link open; forward its
		// URL to the running instance instead of opening a second window.
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: "com.cravfted.desktop",
			OnSecondInstanceLaunch: func(data application.SecondInstanceData) {
				for _, arg := range data.Args {
					if strings.Contains(arg, "://") {
						auth.HandleDeepLink(authService, arg)
					}
				}
				focusMainWindow()
			},
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		// GNOME/KDE on Wayland match a window to its launcher by this ID: it must
		// equal the .desktop file name scripts/install.sh writes
		// (com.cravfted.desktop.desktop), or the dock shows a generic icon.
		// Without it Wails derives one from Name ("org.wails.cravfted").
		Linux: application.LinuxOptions{ApplicationID: "com.cravfted.desktop"},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
	})

	// macOS delivers deep links as an Apple Event; Linux passes the first
	// launch's URL as os.Args[1]. Wails reports both as this event.
	app.Event.OnApplicationEvent(events.Common.ApplicationLaunchedWithUrl, func(event *application.ApplicationEvent) {
		auth.HandleDeepLink(authService, event.Context().URL())
		focusMainWindow()
	})

	// Create a new window with the necessary options.
	// 'Title' is the title of the window.
	// 'Mac' options tailor the window when running on macOS.
	// 'BackgroundColour' is the background colour of the window.
	// 'URL' is the URL that will be loaded into the webview.
	app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title: "Cravfted",
		// Window sized to the golden ratio (1000 / 618 ≈ 1.618).
		Width:  1300,
		Height: 803,
		Mac: application.MacWindow{
			InvisibleTitleBarHeight: 50,
			Backdrop:                application.MacBackdropTranslucent,
			TitleBar:                application.MacTitleBarHiddenInset,
		},
		BackgroundColour: application.NewRGB(6, 7, 15),
		URL:              "/",
	})

	// Release builds check GitHub Releases on launch and every 6 hours, and
	// open the built-in updater window when a newer desktop-v* release exists.
	// Other builds get the no-op stand-ins in internal/updater/updater_dev.go.
	if err := updater.Init(app, logger); err != nil {
		logger.Error("updater unavailable", "error", err)
	} else {
		releases.SetInstaller(releasesService, updater.Installer(app))
	}
	updater.CheckOnLaunch(app, logger)

	// Run the application. This blocks until the application has been exited.
	err := app.Run()

	// If an error occurred while running the application, log it and exit.
	if err != nil {
		log.Fatal(err)
	}
}

// embeddingCatalog is the built-in model list, with CRAVFTED_EMBEDDING_MODEL
// (any bundle URL or path, or a plain .tflite) first when set, for
// development.
func embeddingCatalog() []embeddings.EmbeddingModelDescriptor {
	catalog := embeddings.DefaultEmbeddingModelCatalog()
	if source := os.Getenv(embeddings.ModelEnvVar); source != "" {
		custom := embeddings.CustomEmbeddingModelDescriptor(source)
		catalog = append([]embeddings.EmbeddingModelDescriptor{custom}, catalog...)
	}
	return catalog
}

// embeddingSequenceLength reads CRAVFTED_EMBEDDING_SEQUENCE_LENGTH (0: the
// model's default).
func embeddingSequenceLength() int {
	if parsed, err := strconv.Atoi(os.Getenv(embeddings.EmbeddingGemmaSequenceLengthEnvVar)); err == nil {
		return parsed
	}
	return 0
}

// focusMainWindow brings the app forward after the browser hands back.
func focusMainWindow() {
	app := application.Get()
	if app == nil {
		return
	}
	windows := app.Window.GetAll()
	if len(windows) == 0 {
		return
	}
	windows[0].Show()
	windows[0].Focus()
}
