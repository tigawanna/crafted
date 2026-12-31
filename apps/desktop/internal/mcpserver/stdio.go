package mcpserver

import (
	"context"
	"fmt"
	"log/slog"
	"net"
	"sync"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/tigawanna/crafted/apps/desktop/internal/buildinfo"
)

// StdioOptions configures RunStdio.
type StdioOptions struct {
	// Transport is what the MCP client talks over; nil means stdin/stdout,
	// which is how Claude Desktop and Claude Code run a server command.
	Transport mcp.Transport
	// Addr is where a running app would serve MCP (Addr()).
	Addr string
	// Open opens the library itself when no app answers on Addr. It returns
	// the tools' dependencies and a func that closes what it opened. It may be
	// called again after that, when the app was opened and closed in between.
	Open func() (Deps, func(), error)
	Log  *slog.Logger
}

// RunStdio is the headless entry point (`cravfted mcp`). It keeps one
// connection to the MCP client and decides per call where the work happens:
//   - the app is serving MCP on Addr: the call goes to it, so there is one
//     writer and the window shows the change at once;
//   - otherwise: the library is opened here, without a window or sync. New
//     events wait in the outbox until the app syncs.
//
// Deciding per call, not once at startup, is what lets the user open or close
// the app in the middle of an agent's session.
//
// It returns when the client closes the connection or ctx is cancelled.
func RunStdio(ctx context.Context, opts StdioOptions) error {
	transport := opts.Transport
	if transport == nil {
		transport = &mcp.StdioTransport{}
	}
	router := &router{opts: opts}
	// defer: closes the library when RunStdio returns, however it returns.
	defer router.closeLocal()
	server := mcp.NewServer(implementation(""), &mcp.ServerOptions{
		Instructions: instructions,
		// This server registers no tools of its own, so it has to say that it
		// offers some; the middleware answers for them.
		Capabilities: &mcp.ServerCapabilities{Tools: &mcp.ToolCapabilities{}},
	})
	server.AddReceivingMiddleware(router.route)
	// Run serves until the client disconnects (stdin closes) or ctx ends.
	return server.Run(ctx, transport)
}

// router sends tool calls to the running app or to a library opened here.
type router struct {
	opts StdioOptions

	// mu guards local. A call into the local library holds the read lock for
	// as long as it runs, so several may run at once; opening and closing take
	// the write lock and so wait for them. A call to the app holds no lock.
	// Nothing takes the lock twice in one goroutine: a waiting writer blocks
	// new readers, so a second RLock could wait for itself.
	mu    sync.RWMutex
	local *localLibrary
}

// localLibrary is the headless server over a library this process opened,
// with a client connected to it in memory.
type localLibrary struct {
	session *mcp.ClientSession
	close   func()
}

func (r *router) route(next mcp.MethodHandler) mcp.MethodHandler {
	return func(ctx context.Context, method string, req mcp.Request) (mcp.Result, error) {
		// A type switch: request has the matched type inside each case.
		switch request := req.(type) {
		case *mcp.ListToolsRequest:
			return r.with(ctx, request.Session, func(session *mcp.ClientSession) (mcp.Result, error) {
				// Not request.Params as it came: its Meta describes the agent's
				// own connection (its protocol version), and this is another one.
				params := &mcp.ListToolsParams{}
				if request.Params != nil {
					params.Cursor = request.Params.Cursor
				}
				return session.ListTools(ctx, params)
			})
		case *mcp.CallToolRequest:
			return r.with(ctx, request.Session, func(session *mcp.ClientSession) (mcp.Result, error) {
				params := &mcp.CallToolParams{Name: request.Params.Name}
				if len(request.Params.Arguments) > 0 {
					params.Arguments = request.Params.Arguments
				}
				return session.CallTool(ctx, params)
			})
		default:
			return next(ctx, method, req)
		}
	}
}

// with runs do against the app when it is open, else against the library here.
func (r *router) with(ctx context.Context, caller *mcp.ServerSession, do func(*mcp.ClientSession) (mcp.Result, error)) (mcp.Result, error) {
	if appListening(r.opts.Addr) {
		app, err := r.connectApp(ctx, caller)
		if err == nil {
			defer app.Close()
			// The app is the writer now; let go of the file. Reopening it later
			// is cheap next to an agent's thinking time.
			r.closeLocal()
			// No fallback once the call is on its way: if the app quits halfway,
			// it may have written already, and running it again would write twice.
			return do(app)
		}
		r.opts.Log.Warn("mcp: something answers where the app would, but not as the app", "addr", r.opts.Addr, "error", err)
	}
	return r.withLocal(ctx, do)
}

// connectApp opens a session for one call. Over loopback that takes a couple
// of milliseconds, and it means an app that was restarted is never met with a
// session it no longer knows.
func (r *router) connectApp(ctx context.Context, caller *mcp.ServerSession) (*mcp.ClientSession, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	// The app shows who is working, so it gets the agent's name, not ours.
	client := mcp.NewClient(implementation(clientName(caller)), nil)
	return client.Connect(ctx, &mcp.StreamableClientTransport{
		Endpoint:             "http://" + r.opts.Addr + Path,
		DisableStandaloneSSE: true, // one question, one answer; no stream to keep open
	}, nil)
}

func (r *router) withLocal(ctx context.Context, do func(*mcp.ClientSession) (mcp.Result, error)) (mcp.Result, error) {
	for {
		r.mu.RLock()
		if r.local != nil {
			// The deferred unlock runs when withLocal returns, after do.
			defer r.mu.RUnlock()
			return do(r.local.session)
		}
		r.mu.RUnlock()
		if err := r.openLocal(); err != nil {
			return nil, err
		}
		// Loop: take the read lock and look again. The app may have opened, and
		// another call closed the library, between the two locks.
	}
}

func (r *router) openLocal() error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.local != nil {
		return nil // another call opened it while this one waited
	}
	r.opts.Log.Info("mcp: no app running; opening the library headless")
	deps, closeLibrary, err := r.opts.Open()
	if err != nil {
		return fmt.Errorf("open the library: %w", err)
	}
	deps.Log = r.opts.Log
	server, err := newServer(deps)
	if err != nil {
		closeLibrary()
		return err
	}
	// Background, not the call's context: this connection outlives the call.
	serverSide, clientSide := mcp.NewInMemoryTransports()
	serving, err := server.Connect(context.Background(), serverSide, nil)
	if err != nil {
		closeLibrary()
		return err
	}
	session, err := mcp.NewClient(implementation(""), nil).Connect(context.Background(), clientSide, nil)
	if err != nil {
		_ = serving.Close()
		closeLibrary()
		return err
	}
	r.local = &localLibrary{session: session, close: func() {
		_ = session.Close()
		_ = serving.Wait()
		closeLibrary()
	}}
	return nil
}

func (r *router) closeLocal() {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.local == nil {
		return
	}
	r.local.close()
	r.local = nil
}

// appListening reports whether something accepts connections on addr.
func appListening(addr string) bool {
	conn, err := net.DialTimeout("tcp", addr, 300*time.Millisecond)
	if err != nil {
		return false
	}
	_ = conn.Close()
	return true
}

// implementation names this program in the MCP handshake; name "" is CraVfted.
func implementation(name string) *mcp.Implementation {
	if name == "" {
		name = "cravfted"
	}
	return &mcp.Implementation{Name: name, Version: buildinfo.Version}
}
