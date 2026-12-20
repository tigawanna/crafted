package mcpserver

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// fakeLibrary satisfies Library with a map: no database needed.
type fakeLibrary struct {
	counts map[string]int
	closed bool
}

func (f fakeLibrary) Count(collection string, _ *es.Filter) (int, error) {
	return f.counts[collection], nil
}

func (f fakeLibrary) Names() ([]string, error) {
	if f.closed {
		return nil, errors.New("store: not open")
	}
	return []string{"job", "resume"}, nil
}

// connect starts the handler on a random loopback port and connects a real
// MCP client to it over Streamable HTTP, as Claude Code would.
func connect(t *testing.T, library Library) *mcp.ClientSession {
	t.Helper()
	server := httptest.NewServer(NewHandler(HandlerOptions{Library: library, Version: "test", Log: slog.New(slog.DiscardHandler)}))
	// t.Cleanup runs after the test, like a defer for the whole test.
	t.Cleanup(server.Close)
	client := mcp.NewClient(&mcp.Implementation{Name: "test-client", Version: "test"}, nil)
	session, err := client.Connect(context.Background(), &mcp.StreamableClientTransport{Endpoint: server.URL + Path}, nil)
	if err != nil {
		t.Fatalf("connect: %v", err)
	}
	t.Cleanup(func() { _ = session.Close() })
	return session
}

func callCounts(t *testing.T, session *mcp.ClientSession, args map[string]any) *mcp.CallToolResult {
	t.Helper()
	result, err := session.CallTool(context.Background(), &mcp.CallToolParams{Name: "library_counts", Arguments: args})
	if err != nil {
		t.Fatalf("call: %v", err)
	}
	return result
}

func TestListsTheTool(t *testing.T) {
	session := connect(t, fakeLibrary{})
	tools, err := session.ListTools(context.Background(), nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(tools.Tools) != 1 || tools.Tools[0].Name != "library_counts" || !tools.Tools[0].Annotations.ReadOnlyHint {
		t.Fatalf("want one read-only library_counts tool, got %+v", tools.Tools)
	}
}

func TestCountsEveryCollection(t *testing.T) {
	session := connect(t, fakeLibrary{counts: map[string]int{"job": 3, "resume": 2}})
	result := callCounts(t, session, map[string]any{})
	if result.IsError {
		t.Fatalf("unexpected tool error: %+v", result.Content)
	}
	raw, _ := json.Marshal(result.StructuredContent)
	var got libraryCountsOutput
	if err := json.Unmarshal(raw, &got); err != nil {
		t.Fatal(err)
	}
	want := []collectionCount{{"job", 3}, {"resume", 2}}
	if len(got.Collections) != 2 || got.Collections[0] != want[0] || got.Collections[1] != want[1] {
		t.Fatalf("got %+v, want %+v", got.Collections, want)
	}
}

func TestUnknownCollectionIsAToolError(t *testing.T) {
	session := connect(t, fakeLibrary{})
	result := callCounts(t, session, map[string]any{"collection": "nope"})
	if !result.IsError {
		t.Fatal("want a tool error for an unknown collection")
	}
}

func TestClosedStoreAsksToOpenTheApp(t *testing.T) {
	session := connect(t, fakeLibrary{closed: true})
	result := callCounts(t, session, map[string]any{})
	text, _ := result.Content[0].(*mcp.TextContent)
	if !result.IsError || text == nil || !strings.Contains(text.Text, "open the CraVfted desktop window") {
		t.Fatalf("want the open-the-app error, got %+v", result.Content)
	}
}

func TestRejectsBrowserOrigins(t *testing.T) {
	handler := NewHandler(HandlerOptions{Library: fakeLibrary{}, Version: "test", Log: slog.New(slog.DiscardHandler)})
	request := httptest.NewRequest(http.MethodPost, Path, strings.NewReader(`{}`))
	request.Header.Set("Origin", "https://evil.example")
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusForbidden {
		t.Fatalf("want 403, got %d", recorder.Code)
	}
}
