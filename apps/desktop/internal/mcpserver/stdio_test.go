package mcpserver

import (
	"context"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/tigawanna/crafted/apps/desktop/internal/store"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// freeAddr is a loopback address nothing listens on.
func freeAddr(t *testing.T) string {
	t.Helper()
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := listener.Addr().String()
	_ = listener.Close()
	return addr
}

// runStdio starts RunStdio on one end of an in-memory pipe (standing in for
// stdin/stdout) and connects a client to the other end. It returns the
// client session and a channel that receives RunStdio's result.
func runStdio(t *testing.T, opts StdioOptions) (*mcp.ClientSession, <-chan error) {
	t.Helper()
	serverSide, clientSide := mcp.NewInMemoryTransports()
	opts.Transport = serverSide
	opts.Log = slog.New(slog.DiscardHandler)
	result := make(chan error, 1)
	ctx, cancel := context.WithCancel(context.Background())
	t.Cleanup(cancel)
	// The goroutine ends when the client closes its side; result has room
	// for its one value, so it never blocks.
	go func() { result <- RunStdio(ctx, opts) }()
	client := mcp.NewClient(&mcp.Implementation{Name: "test-client", Version: "test"}, nil)
	session, err := client.Connect(ctx, clientSide, nil)
	if err != nil {
		t.Fatalf("connect: %v", err)
	}
	return session, result
}

func waitStopped(t *testing.T, session *mcp.ClientSession, result <-chan error) {
	t.Helper()
	_ = session.Close()
	select {
	case err := <-result:
		if err != nil {
			t.Fatalf("RunStdio: %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("RunStdio didn't stop after the client closed")
	}
}

func TestHeadlessOpensTheLibraryWhenNoAppRuns(t *testing.T) {
	st := newTestStore(t)
	opened := false
	session, result := runStdio(t, StdioOptions{
		Addr: freeAddr(t),
		Open: func() (Deps, func(), error) {
			opened = true
			return Deps{Store: st}, func() {}, nil
		},
	})
	mustCall(t, session, "save_job", map[string]any{"title": "Go Engineer", "company": "Acme", "description": "Go."})
	if !opened || count(t, st, "job") != 1 {
		t.Fatalf("opened=%v jobs=%d", opened, count(t, st, "job"))
	}
	mustRefuse(t, session, "write_rows", ops(insertOp("job", map[string]any{"title": 1})), "")
	waitStopped(t, session, result)
}

func TestHeadlessForwardsToTheRunningApp(t *testing.T) {
	st := newTestStore(t)
	handler, err := NewHandler(Deps{Store: st, Log: slog.New(slog.DiscardHandler)})
	if err != nil {
		t.Fatal(err)
	}
	app := httptest.NewServer(handler)
	t.Cleanup(app.Close)
	session, result := runStdio(t, StdioOptions{
		Addr: strings.TrimPrefix(app.URL, "http://"),
		Open: func() (Deps, func(), error) {
			t.Error("Open was called although the app is running")
			return Deps{Store: store.NewService(t.TempDir()+"/x.db", nil, nil)}, func() {}, nil
		},
	})
	tools, err := session.ListTools(context.Background(), nil)
	if err != nil || len(tools.Tools) != 8 {
		t.Fatalf("tools through the app: %v %v", err, tools)
	}
	mustCall(t, session, "save_job", map[string]any{"title": "Go Engineer", "company": "Acme", "description": "Go."})
	mustRefuse(t, session, "save_job", map[string]any{"title": "x", "company": "y", "description": "z", "status": "hired"}, "schema")
	if count(t, st, "job") != 1 {
		t.Fatalf("the write didn't reach the app's store")
	}
	waitStopped(t, session, result)
}

// The user opens the app while an agent is already connected, then closes it:
// each call goes wherever the library is open, on the same connection.
func TestHeadlessFollowsTheAppOpeningAndClosing(t *testing.T) {
	here, inApp := newTestStore(t), newTestStore(t)
	addr := freeAddr(t)
	opens, closes := 0, 0
	session, result := runStdio(t, StdioOptions{
		Addr: addr,
		Open: func() (Deps, func(), error) {
			opens++
			return Deps{Store: here}, func() { closes++ }, nil
		},
	})
	save := func(title string) {
		t.Helper()
		mustCall(t, session, "save_job", map[string]any{"title": title, "company": "Acme", "description": "Go."})
	}
	check := func(step string, wantHere, wantInApp, wantOpens, wantCloses int) {
		t.Helper()
		if gotHere, gotInApp := count(t, here, "job"), count(t, inApp, "job"); gotHere != wantHere || gotInApp != wantInApp || opens != wantOpens || closes != wantCloses {
			t.Fatalf("%s: here=%d app=%d opens=%d closes=%d", step, gotHere, gotInApp, opens, closes)
		}
	}

	save("before")
	check("app closed", 1, 0, 1, 0)

	var clients []string
	app := NewService(Deps{Store: inApp, Log: slog.New(slog.DiscardHandler), OnActivity: func(a Activity) {
		clients = append(clients, a.Client)
	}}, t.TempDir()+"/mcp.json")
	app.addr = addr
	if err := app.ServiceStartup(context.Background(), application.ServiceOptions{}); err != nil {
		t.Fatal(err)
	}
	save("during")
	check("app open", 1, 1, 1, 1)
	if len(clients) != 1 || clients[0] != "test-client" {
		t.Fatalf("the app saw %v; want the agent's own name", clients)
	}

	if err := app.ServiceShutdown(); err != nil {
		t.Fatal(err)
	}
	save("after")
	check("app closed again", 2, 1, 2, 1)
	waitStopped(t, session, result)
	check("client gone", 2, 1, 2, 2)
}

// Another program on the port must not stop the agent from working.
func TestHeadlessIgnoresAStrangerOnThePort(t *testing.T) {
	st := newTestStore(t)
	stranger := httptest.NewServer(http.NotFoundHandler())
	t.Cleanup(stranger.Close)
	session, result := runStdio(t, StdioOptions{
		Addr: strings.TrimPrefix(stranger.URL, "http://"),
		Open: func() (Deps, func(), error) { return Deps{Store: st}, func() {}, nil },
	})
	mustCall(t, session, "save_job", map[string]any{"title": "Go Engineer", "company": "Acme", "description": "Go."})
	if count(t, st, "job") != 1 {
		t.Fatal("the write was lost")
	}
	waitStopped(t, session, result)
}
