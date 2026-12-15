package main

import (
	"embed"
	"path/filepath"
	"strings"

	"log"
	"time"

	"github.com/adrg/xdg"
	"github.com/tigawanna/crafted/apps/desktop/internal/applog"
	"github.com/tigawanna/crafted/apps/desktop/internal/auth"
	"github.com/tigawanna/crafted/apps/desktop/internal/devenv"
	"github.com/tigawanna/crafted/apps/desktop/internal/store"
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

func init() {
	// Register a custom event whose associated data type is string.
	// This is not required, but the binding generator will pick up registered events
	// and provide a strongly typed JS/TS API for them.
	application.RegisterEvent[string]("time")
	application.RegisterEvent[auth.SessionInfo](auth.ChangedEvent)
	application.RegisterEvent[es.Change](store.ChangedEvent)
	application.RegisterEvent[es.SyncStatus](store.StatusEvent)
}

// main function serves as the application's entry point. It initializes the application, creates a window,
// and starts a goroutine that emits a time-based event every second. It subsequently runs the application and
// logs any error that might occur.
func main() {
	// Logs go to stderr and to $XDG_STATE_HOME/CraVfted/logs/desktop.log
	// (~/.local/state/... on Linux). CRAVFTED_LOG_LEVEL=debug for more.
	logger, _, logFile := applog.Open("CraVfted")
	defer logFile.Close()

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

	// Create a new Wails application by providing the necessary options.
	// Variables 'Name' and 'Description' are for application metadata.
	// 'Assets' configures the asset server with the 'FS' variable pointing to the frontend files.
	// 'Bind' is a list of Go struct instances. The frontend has access to the methods of these instances.
	// 'Mac' options tailor the application when running an macOS.
	app := application.New(application.Options{
		Name:        "CraVfted",
		Logger:      logger,
		Description: "CraVfted desktop",
		Services: []application.Service{
			application.NewService(authService),
			application.NewService(storeService),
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

	// Create a goroutine that emits an event containing the current time every second.
	// The frontend can listen to this event and update the UI accordingly.
	go func() {
		for {
			now := time.Now().Format(time.RFC1123)
			app.Event.Emit("time", now)
			time.Sleep(time.Second)
		}
	}()

	// Run the application. This blocks until the application has been exited.
	err := app.Run()

	// If an error occurred while running the application, log it and exit.
	if err != nil {
		log.Fatal(err)
	}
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
