// Package mcpserver lets outside agents (Claude Code, Claude Desktop, any MCP
// client) use the user's local library over the Model Context Protocol.
// Design: docs/desktop.md (MCP). Loopback HTTP, off unless CRAVFTED_MCP=1.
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
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// Environment variables for the spike, until Settings → MCP exists.
const (
	EnableEnvVar = "CRAVFTED_MCP"      // "1" turns the server on
	PortEnvVar   = "CRAVFTED_MCP_PORT" // default DefaultPort
	DefaultPort  = 47821
)

// Service runs the MCP server for the app's lifetime. It is a Wails service
// only for the ServiceStartup / ServiceShutdown lifecycle hooks; it exports
// no other methods, so nothing is bound into the frontend.
type Service struct {
	enabled bool
	addr    string
	deps    Deps
	log     *slog.Logger
	// server is set in ServiceStartup and read in ServiceShutdown. Wails
	// calls the two in order on its own goroutine, never at once, so no
	// mutex is needed; the HTTP goroutines never touch this field.
	server *http.Server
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

// NewService reads the settings from the environment. deps.Store must be
// set; deps.Search may be nil.
func NewService(deps Deps) *Service {
	return &Service{
		enabled: os.Getenv(EnableEnvVar) == "1",
		addr:    Addr(),
		deps:    deps,
		log:     deps.Log,
	}
}

// ServiceStartup is a Wails lifecycle hook: it runs once before the window
// opens. A busy port is logged, not returned: an error here would stop the
// whole app from starting, and MCP is optional.
func (s *Service) ServiceStartup(_ context.Context, _ application.ServiceOptions) error {
	if !s.enabled {
		s.log.Info("mcp off", "enable", EnableEnvVar+"=1")
		return nil
	}
	handler, err := NewHandler(s.deps)
	if err != nil {
		s.log.Error("mcp tools unavailable", "error", err)
		return nil
	}
	// Listen first (not ListenAndServe in the goroutine) so a busy port is
	// known here, before we claim the server is running.
	listener, err := net.Listen("tcp", s.addr)
	if err != nil {
		s.log.Error("mcp listen failed", "addr", s.addr, "error", err)
		return nil
	}
	s.server = &http.Server{Handler: handler, ReadHeaderTimeout: 10 * time.Second}
	// This goroutine serves until ServiceShutdown calls Shutdown/Close, which
	// makes Serve return http.ErrServerClosed. Nobody waits for it: Shutdown
	// itself waits for in-flight requests, and the process exits after.
	go func() {
		if err := s.server.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
			s.log.Error("mcp server stopped", "error", err)
		}
	}()
	s.log.Info("mcp listening", "url", "http://"+s.addr+Path)
	return nil
}

// ServiceShutdown is the matching Wails hook. Shutdown lets in-flight calls
// finish for up to two seconds; open streams (a client's idle SSE
// connection) don't end on their own, so Close cuts what is left.
func (s *Service) ServiceShutdown() error {
	if s.server == nil {
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	// defer runs cancel when this function returns, releasing the timer.
	defer cancel()
	if err := s.server.Shutdown(ctx); err != nil {
		return s.server.Close()
	}
	return nil
}
