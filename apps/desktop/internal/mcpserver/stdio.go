package mcpserver

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// StdioOptions configures RunStdio.
type StdioOptions struct {
	// Transport is what the MCP client talks over; nil means stdin/stdout,
	// which is how Claude Desktop and Claude Code run a server command.
	Transport mcp.Transport
	// Addr is where a running app would serve MCP (Addr()).
	Addr string
	// Open opens the library itself when no app answers on Addr. It returns
	// the tools' dependencies and a func that closes what it opened.
	Open func() (Deps, func(), error)
	Log  *slog.Logger
}

// RunStdio is the headless entry point (`cravfted mcp`), forward or open:
//   - an app is serving MCP on Addr: every message is passed through to it,
//     so there is one writer and the app's window sees changes live;
//   - otherwise: open the library here, without a window or sync, and serve
//     the same tools. New events wait in the outbox until the app syncs.
//
// It returns when the client closes the connection or ctx is cancelled.
func RunStdio(ctx context.Context, opts StdioOptions) error {
	transport := opts.Transport
	if transport == nil {
		transport = &mcp.StdioTransport{}
	}
	if appListening(opts.Addr) {
		opts.Log.Info("mcp: forwarding to the running app", "addr", opts.Addr)
		return forward(ctx, transport, &mcp.StreamableClientTransport{Endpoint: "http://" + opts.Addr + Path})
	}
	opts.Log.Info("mcp: no app running; opening the library headless")
	deps, closeLibrary, err := opts.Open()
	if err != nil {
		return fmt.Errorf("open the library: %w", err)
	}
	// defer: closes the store when RunStdio returns, however it returns.
	defer closeLibrary()
	deps.Log = opts.Log
	server, err := newServer(deps)
	if err != nil {
		return err
	}
	// Run serves until the client disconnects (stdin closes) or ctx ends.
	return server.Run(ctx, transport)
}

// appListening reports whether something accepts connections on addr. Only
// the app listens there (off unless CRAVFTED_MCP=1); anything else would
// fail the first forwarded message with a clear error.
func appListening(addr string) bool {
	conn, err := net.DialTimeout("tcp", addr, 300*time.Millisecond)
	if err != nil {
		return false
	}
	_ = conn.Close()
	return true
}

// forward links the client's connection to the app's, message by message.
// It works on raw JSON-RPC messages, so every tool, and any tool added
// later, passes through without this code knowing about it.
func forward(ctx context.Context, local, remote mcp.Transport) error {
	client, err := local.Connect(ctx)
	if err != nil {
		return err
	}
	app, err := remote.Connect(ctx)
	if err != nil {
		_ = client.Close()
		return err
	}
	// Two goroutines, one per direction. Each sends its result on done when
	// its side stops (the client closed stdin, the app went away). The
	// channel has room for both, so the second never blocks, even though
	// only the first result is read.
	done := make(chan error, 2)
	go pump(ctx, client, app, done)
	go pump(ctx, app, client, done)
	err = <-done
	// Closing both connections unblocks the other goroutine's Read, so it
	// returns too; nobody needs to wait for it, since the process exits.
	_ = client.Close()
	_ = app.Close()
	if errors.Is(err, io.EOF) || errors.Is(err, context.Canceled) {
		return nil
	}
	return err
}

func pump(ctx context.Context, from, to mcp.Connection, done chan<- error) {
	for {
		message, err := from.Read(ctx)
		if err != nil {
			done <- err
			return
		}
		if err := to.Write(ctx, message); err != nil {
			done <- err
			return
		}
	}
}
