// The opposite constraint to updater.go: exactly one of the two files is in
// any build, so main.go can call Init and CheckOnLaunch either way.
//
//go:build !production

package updater

import (
	"context"
	"log/slog"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// Init does nothing outside release builds: `wails3 dev` and plain `go build`
// run at version 0.0.0 and would otherwise offer to "upgrade" to a release.
func Init(_ *application.App, _ *slog.Logger) error {
	return nil
}

// CheckOnLaunch does nothing outside release builds (see Init).
func CheckOnLaunch(_ *application.App, _ *slog.Logger) {}

// Installer is nil outside release builds, so the page offers downloads
// instead of an in-place update it could not perform.
func Installer(_ *application.App) func(ctx context.Context) error { return nil }
