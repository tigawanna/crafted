// This file only compiles into release builds: the build constraint below
// keeps it out unless `go build -tags production` (what `wails3 build` and the
// release workflow use). updater_dev.go is its stand-in for every other build.
//
//go:build production

// Package updater keeps installed copies of CraVfted current from GitHub
// Releases, using the updater built into Wails v3 (app.Updater).
package updater

import (
	"context"
	// A blank import (the _) runs a package only for its side effects. Here it
	// switches on the //go:embed directives below.
	_ "embed"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/updater"
	"github.com/wailsapp/wails/v3/pkg/updater/providers/github"

	"github.com/tigawanna/crafted/apps/desktop/internal/buildinfo"
)

const updaterRepository = "tigawanna/crafted"

// //go:embed copies the file into the binary at compile time, so the updater
// window needs no files on disk and no network to draw itself.
//
//go:embed updater-window.html
var updaterWindowHTML string

// Init wires the Wails updater to GitHub Releases. With a key in
// updater-public-key.txt every release must carry Ed25519ph signatures (see
// signedReleaseProvider); without one it falls back to the SHA256SUMS digest.
//
// It is a package-level function, not a method on a bound service, so Wails
// does not expose it to the frontend.
func Init(app *application.App, logger *slog.Logger) error {
	githubProvider, err := github.New(github.Config{
		Repository:    updaterRepository,
		ChecksumAsset: "SHA256SUMS",
		AssetMatcher:  matchReleaseAsset,
		HTTPClient:    newGitHubClient(http.DefaultTransport),
	})
	if err != nil {
		return err
	}
	publicKey, err := updaterPublicKey()
	if err != nil {
		return err
	}
	// updater.Provider is an interface; both the GitHub provider and our
	// signing wrapper satisfy it, so this variable can hold either.
	var provider updater.Provider = githubProvider
	if publicKey != nil {
		provider = newSignedReleaseProvider(githubProvider)
	} else {
		logger.Warn("updater has no public key; releases are only digest-checked")
	}
	logger.Info("updater configured", "repository", updaterRepository, "version", buildinfo.Version, "signed", publicKey != nil)
	return app.Updater.Init(updater.Config{
		CurrentVersion: buildinfo.Version,
		Providers:      []updater.Provider{provider},
		PublicKey:      publicKey,
		CheckInterval:  6 * time.Hour,
		Window: &updater.BuiltinWindow{
			HTML: updaterWindowHTML,
			// The page draws its own draggable title bar and close button, and
			// lays out in two columns at this size (see updater-window.html).
			Options: updater.WindowOptions{
				Title:     buildinfo.Name + " — Update",
				Width:     720,
				Height:    500,
				Frameless: true,
			},
		},
	})
}

// CheckOnLaunch performs one silent check shortly after startup. Check alone
// opens no window, so an up-to-date launch stays quiet; the built-in window
// opens only when a newer release is actually available.
//
// It starts one goroutine and returns at once, so it never delays startup.
// Nothing waits for that goroutine: it ends after one check, or with the
// process if the user quits first.
func CheckOnLaunch(app *application.App, logger *slog.Logger) {
	go func() {
		time.Sleep(2 * time.Second)
		ctx := context.Background()
		release, err := app.Updater.Check(ctx)
		if err != nil {
			logger.Warn("update check failed", "error", err)
			return
		}
		if release == nil {
			logger.Info("no update available", "version", buildinfo.Version)
			return
		}
		logger.Info("update available", "version", release.Version)
		if err := app.Updater.CheckAndInstall(ctx); err != nil {
			logger.Error("update install failed", "error", err)
		}
	}()
}

// matchReleaseAsset only selects artifacts the updater can swap in: a single
// binary (Linux/Windows) or the macOS .app zip. It returns -1 for "nothing
// suitable", which the provider reports as an error.
func matchReleaseAsset(req updater.CheckRequest, assets []github.ReleaseAsset) int {
	platform := strings.ToLower(req.Platform)
	arch := strings.ToLower(req.Arch)
	exact := "cravfted-" + platform + "-" + arch

	for i, asset := range assets {
		name := strings.ToLower(asset.Name)
		if name == exact || name == exact+".exe" {
			return i
		}
	}
	if platform == "darwin" {
		for i, asset := range assets {
			name := strings.ToLower(asset.Name)
			if name == "cravfted-darwin-universal.zip" {
				return i
			}
		}
	}
	return -1
}

// Installer returns a func that hands the newest release to the built-in
// updater window, for the status bar's "update available" chip and Settings
// → About. A closure: the returned func keeps app from this call.
func Installer(app *application.App) func(ctx context.Context) error {
	return func(ctx context.Context) error { return app.Updater.CheckAndInstall(ctx) }
}
