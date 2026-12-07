// Package applog writes the desktop app's logs (Wails system messages and
// our own) as JSON lines to a file in the OS state directory, and as text to
// stderr. Wails' production logger discards everything, so the file is the
// only record of what went wrong on a user's machine.
package applog

import (
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"strings"

	"github.com/adrg/xdg"
)

// maxBytes rotates the log at startup once it passes this size (keeps one .1).
const maxBytes = 5 << 20

// Open returns a logger and the log file path. Level comes from
// CRAVFTED_LOG_LEVEL (debug, info, warn, error; default info). If the file
// cannot be opened, it logs to stderr only and returns an empty path.
func Open(appName string) (*slog.Logger, string, io.Closer) {
	level := parseLevel(os.Getenv("CRAVFTED_LOG_LEVEL"))
	stderr := slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: level})

	path, err := xdg.StateFile(filepath.Join(appName, "logs", "desktop.log"))
	if err != nil {
		logger := slog.New(stderr)
		logger.Warn("log file unavailable", "error", err)
		return logger, "", io.NopCloser(nil)
	}
	rotate(path)
	file, err := os.OpenFile(path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		logger := slog.New(stderr)
		logger.Warn("log file unavailable", "path", path, "error", err)
		return logger, "", io.NopCloser(nil)
	}
	fileHandler := slog.NewJSONHandler(file, &slog.HandlerOptions{Level: level, AddSource: level <= slog.LevelDebug})
	logger := slog.New(slog.NewMultiHandler(stderr, fileHandler))
	logger.Info("logging to file", "path", path, "level", level.String())
	return logger, path, file
}

func rotate(path string) {
	info, err := os.Stat(path)
	if err != nil || info.Size() < maxBytes {
		return
	}
	_ = os.Rename(path, path+".1")
}

func parseLevel(value string) slog.Level {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "debug":
		return slog.LevelDebug
	case "warn", "warning":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}
