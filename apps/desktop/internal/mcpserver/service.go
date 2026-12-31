// Package mcpserver lets outside agents (Claude Code, Claude Desktop, any MCP
// client) use the user's local library over the Model Context Protocol.
// Design: docs/desktop.md (MCP). Loopback HTTP, on unless the user turns it off.
// The tools run in Go against the store, with no window needed: reads are
// generic; writes go through named tools that check every row against the
// page's own row schemas (generated from Zod) before it becomes an event.
package mcpserver

import (
	"context"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// Environment variables, for development and scripts. They win over Settings.
const (
	EnableEnvVar = "CRAVFTED_MCP"      // "1" forces the server on, "0" off
	PortEnvVar   = "CRAVFTED_MCP_PORT" // default DefaultPort
	DefaultPort  = 47821
)

// Status is what Settings → Agents shows.
type Status struct {
	Enabled bool `json:"enabled"`
	// Running is false while enabled when the port was busy; Error says so.
	Running bool   `json:"running"`
	Error   string `json:"error"`
	// Forced is true when CRAVFTED_MCP decides, so the switch can't.
	Forced bool   `json:"forced"`
	URL    string `json:"url"`
	// Command starts the headless server, which passes calls to the app
	// whenever it is open: the one setup that works either way.
	Command string `json:"command"`
}

// Service runs the MCP server while the app is open. Wails binds its exported
// methods (Status, SetEnabled) to generated TypeScript functions.
type Service struct {
	addr         string
	settingsPath string
	deps         Deps
	log          *slog.Logger

	// mu guards the fields below: the page can call Status and SetEnabled at
	// the same time, each on its own goroutine. Unlike most locks here it is
	// held while stop waits for running calls (two seconds at most), so an
	// off-then-on click can't start a second server on the same port. That
	// can't deadlock, because no tool call ever takes mu.
	mu      sync.Mutex
	enabled bool
	forced  bool
	server  *http.Server // nil while stopped
	err     error        // why the last start failed
}

// Addr is the loopback address the app serves MCP on: 127.0.0.1 and
// CRAVFTED_MCP_PORT, or DefaultPort. The headless command uses it to find a
// running app.
func Addr() string {
	port := DefaultPort
	// The "if with a short statement" form: parsed and err exist only
	// inside this if.
	if parsed, err := strconv.Atoi(os.Getenv(PortEnvVar)); err == nil && parsed > 0 {
		port = parsed
	}
	// Loopback only: never reachable from another machine.
	return net.JoinHostPort("127.0.0.1", strconv.Itoa(port))
}

// NewService reads the saved choice and the environment. deps.Store must be
// set; deps.Search may be nil.
func NewService(deps Deps, settingsPath string) *Service {
	s := &Service{
		addr: Addr(), settingsPath: settingsPath, deps: deps, log: deps.Log,
		enabled: loadSettings(settingsPath).Enabled,
	}
	switch os.Getenv(EnableEnvVar) {
	case "1":
		s.enabled, s.forced = true, true
	case "0":
		s.enabled, s.forced = false, true
	}
	return s
}

// ServiceStartup is a Wails lifecycle hook: it runs once before the window
// opens. A busy port is logged and shown in Settings, not returned: an error
// here would stop the whole app from starting, and MCP is optional.
func (s *Service) ServiceStartup(_ context.Context, _ application.ServiceOptions) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.enabled {
		s.start()
	} else {
		s.log.Info("mcp off")
	}
	return nil
}

// ServiceShutdown is the matching Wails hook.
func (s *Service) ServiceShutdown() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.stop()
}

// Status reports whether agents can reach the app, and how.
func (s *Service) Status() Status {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.status()
}

// SetEnabled turns the server on or off now and remembers it.
func (s *Service) SetEnabled(enabled bool) (Status, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.forced {
		return s.status(), errors.New(EnableEnvVar + " decides this; unset it to use the switch")
	}
	if err := saveSettings(s.settingsPath, Settings{Enabled: enabled}); err != nil {
		return s.status(), err
	}
	s.enabled = enabled
	if !enabled {
		// Stop first: in "return s.status(), s.stop()" Go would read the status
		// before stopping.
		err := s.stop()
		return s.status(), err
	}
	if s.server == nil {
		s.start()
	}
	return s.status(), nil
}

// status, start and stop need mu held by the caller.
func (s *Service) status() Status {
	status := Status{Enabled: s.enabled, Running: s.server != nil, Forced: s.forced, URL: "http://" + s.addr + Path}
	if s.err != nil {
		status.Error = s.err.Error()
	}
	status.Command = commandPath()
	return status
}

// commandPath is where an agent finds this program after the app has closed.
// An AppImage runs from a mount that is gone by then; its runtime puts that
// mount in APPDIR and the file the user launched in APPIMAGE. The mount is
// checked because a terminal opened from another AppImage passes its own on.
func commandPath() string {
	path, err := os.Executable()
	if err != nil {
		return "cravfted"
	}
	image, mount := os.Getenv("APPIMAGE"), os.Getenv("APPDIR")
	if image != "" && mount != "" && strings.HasPrefix(path, mount+string(os.PathSeparator)) {
		return image
	}
	return path
}

func (s *Service) start() {
	s.err = nil
	handler, err := NewHandler(s.deps)
	if err != nil {
		s.err = err
		s.log.Error("mcp tools unavailable", "error", err)
		return
	}
	// Listen first (not ListenAndServe in the goroutine) so a busy port is
	// known here, before we claim the server is running.
	listener, err := net.Listen("tcp", s.addr)
	if err != nil {
		s.err = err
		s.log.Error("mcp listen failed", "addr", s.addr, "error", err)
		return
	}
	// A local variable: the goroutine must not read s.server, which mu guards.
	server := &http.Server{Handler: handler, ReadHeaderTimeout: 10 * time.Second}
	s.server = server
	// This goroutine serves until stop calls Shutdown/Close, which makes Serve
	// return http.ErrServerClosed. Nobody waits for it: Shutdown itself waits
	// for in-flight requests.
	go func() {
		if err := server.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
			s.log.Error("mcp server stopped", "error", err)
		}
	}()
	s.log.Info("mcp listening", "url", "http://"+s.addr+Path)
}

// stop lets in-flight calls finish for up to two seconds; open streams (a
// client's idle SSE connection) don't end on their own, so Close cuts what is
// left.
func (s *Service) stop() error {
	if s.server == nil {
		return nil
	}
	server := s.server
	s.server = nil
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	// defer runs cancel when this function returns, releasing the timer.
	defer cancel()
	if err := server.Shutdown(ctx); err != nil {
		return server.Close()
	}
	return nil
}
