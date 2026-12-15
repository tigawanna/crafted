// Package reveal shows a file or folder in the system file manager, with the
// file selected where the platform allows it.
//
// Wails has app.Env.OpenFileManager for this, but on Linux it runs the file
// manager's own launch command and waits for it with a 10-second timeout.
// When Nautilus is not already running, that command lives as long as its
// window, so after 10 seconds Wails kills it and the window vanishes. Here we
// either ask a running file manager over D-Bus (which returns at once), or
// start the program and do not wait for it.
package reveal

import (
	"context"
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"time"
)

// Path opens the file manager on path: the folder itself, or the folder that
// holds a file with the file selected.
func Path(path string) error {
	absolute, err := filepath.Abs(path)
	if err != nil {
		return err
	}
	info, err := os.Stat(absolute)
	if err != nil {
		return fmt.Errorf("reveal: %w", err)
	}
	// runtime.GOOS is the OS the binary was built for, fixed at compile time.
	switch runtime.GOOS {
	case "darwin":
		if info.IsDir() {
			return start("open", absolute)
		}
		return start("open", "-R", absolute) // -R: reveal in Finder
	case "windows":
		if info.IsDir() {
			return start("explorer", absolute)
		}
		return start("explorer", "/select,"+absolute)
	default:
		if showItems(absolute) == nil {
			return nil
		}
		folder := absolute
		if !info.IsDir() {
			folder = filepath.Dir(absolute)
		}
		return start("xdg-open", folder)
	}
}

// showItems asks the session's file manager to open a window with path
// selected, through the freedesktop FileManager1 D-Bus interface (Nautilus,
// Dolphin, Nemo, Caja, Thunar). gdbus returns as soon as the request is
// accepted; the timeout only guards against a hung session bus.
func showItems(path string) error {
	// context.WithTimeout makes a context that cancels itself after 3 s;
	// exec.CommandContext kills gdbus if it is still running then. defer
	// cancel() frees the timer however this function returns.
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	uri := (&url.URL{Scheme: "file", Path: path}).String()
	return exec.CommandContext(ctx, "gdbus", "call", "--session",
		"--dest", "org.freedesktop.FileManager1",
		"--object-path", "/org/freedesktop/FileManager1",
		"--method", "org.freedesktop.FileManager1.ShowItems",
		fmt.Sprintf("['%s']", uri), "",
	).Run()
}

// start launches a program without waiting for it to exit: a file manager
// window may stay open for hours. A goroutine waits instead, so the process
// is reaped when it exits (an unreaped child lingers as a zombie on Unix).
func start(name string, args ...string) error {
	cmd := exec.Command(name, args...)
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("reveal: start %s: %w", name, err)
	}
	go func() { _ = cmd.Wait() }()
	return nil
}
