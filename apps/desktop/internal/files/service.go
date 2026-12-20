// Package files saves files the page makes (a résumé PDF) where the user
// picks, through the system's own Save dialog, and remembers that folder for
// next time.
//
// Why this exists: the page used to save with a browser-style download
// (<a download>). In a browser that asks where to save; in the desktop
// WebView it drops the file straight into ~/Downloads with no say and no
// way to find it again from the app.
package files

import (
	"encoding/base64"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"github.com/tigawanna/crafted/apps/desktop/internal/reveal"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// Prompt shows a Save dialog opened in dir with name filled in, and returns
// the chosen path, or "" when the user cancels. A function type, so tests can
// stand in for the real dialog, which needs a running Wails app.
type Prompt func(dir, name string) (string, error)

// Service is a Wails service: every exported method below becomes a
// generated TypeScript function in frontend/bindings.
type Service struct {
	// Set once in NewService, then only read.
	statePath  string // a small JSON file holding the last folder
	defaultDir string // used until the user has saved once
	prompt     Prompt
	log        *slog.Logger

	// mu makes one save run at a time: two Save dialogs at once would race
	// on the remembered folder. Holding it while the dialog is open is fine
	// here; nothing else in the app waits on this lock.
	mu sync.Mutex
}

// NewService remembers the last folder in statePath and starts in defaultDir.
func NewService(statePath, defaultDir string, log *slog.Logger) *Service {
	return &Service{statePath: statePath, defaultDir: defaultDir, prompt: nativePrompt, log: log}
}

// SaveFile asks where to save fileName, writes the bytes there and returns
// the path, or "" when the user cancels. The content comes base64-encoded:
// Wails passes arguments as JSON, which has no bytes type.
func (s *Service) SaveFile(fileName, contentBase64 string) (string, error) {
	content, err := base64.StdEncoding.DecodeString(contentBase64)
	if err != nil {
		return "", fmt.Errorf("files: content is not base64: %w", err)
	}
	s.mu.Lock()
	defer s.mu.Unlock() // defer runs on every return path below

	path, err := s.prompt(s.startDir(), fileName)
	if err != nil || path == "" {
		return "", err // a cancel is ("", nil): not an error
	}
	// A user who typed "resume" instead of "resume.pdf" still gets a PDF.
	if ext := filepath.Ext(fileName); ext != "" && !strings.EqualFold(filepath.Ext(path), ext) {
		path += ext
	}
	if err := writeFile(path, content); err != nil {
		return "", err
	}
	s.rememberDir(filepath.Dir(path))
	return path, nil
}

// RevealFile shows a saved file in the system file manager.
func (s *Service) RevealFile(path string) error {
	return reveal.Path(path)
}

// nativePrompt is the real dialog. application.Get() is the running Wails
// app; Dialog.SaveFile builds a native dialog, and PromptForSingleSelection
// blocks this goroutine (not the UI thread) until the user answers.
func nativePrompt(dir, name string) (string, error) {
	app := application.Get()
	if app == nil {
		return "", fmt.Errorf("files: the app is not running")
	}
	dialog := app.Dialog.SaveFile().
		SetDirectory(dir).
		SetFilename(name).
		CanCreateDirectories(true)
	if ext := strings.TrimPrefix(filepath.Ext(name), "."); ext != "" {
		dialog.AddFilter(strings.ToUpper(ext)+" files", "*."+ext)
	}
	if window := app.Window.Current(); window != nil {
		dialog.AttachToWindow(window) // a sheet over the window, not a free dialog
	}
	return dialog.PromptForSingleSelection()
}

// writeFile writes through a temporary file in the same folder and renames
// it into place, so a failed write never leaves half a PDF under the name
// the user chose (rename within one folder is atomic).
func writeFile(path string, content []byte) error {
	tmp, err := os.CreateTemp(filepath.Dir(path), ".cravfted-save-*")
	if err != nil {
		return fmt.Errorf("files: %w", err)
	}
	defer os.Remove(tmp.Name()) // a no-op once the rename succeeded
	if _, err := tmp.Write(content); err != nil {
		tmp.Close()
		return fmt.Errorf("files: write %s: %w", path, err)
	}
	if err := tmp.Close(); err != nil {
		return fmt.Errorf("files: write %s: %w", path, err)
	}
	if err := os.Chmod(tmp.Name(), 0o644); err != nil { // CreateTemp makes it 0600
		return fmt.Errorf("files: %w", err)
	}
	return os.Rename(tmp.Name(), path)
}
