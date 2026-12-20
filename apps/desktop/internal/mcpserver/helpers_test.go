package mcpserver

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/tigawanna/crafted/apps/desktop/internal/store"
)

// newTestStore is a real store on a temp file, opened the way the app opens
// it at startup, so the tests hit the same SQLite tables and event log.
func newTestStore(t *testing.T) *store.Service {
	t.Helper()
	st := store.NewService(filepath.Join(t.TempDir(), "local.db"), nil, nil)
	specs, err := store.AppCollectionSpecs()
	if err != nil {
		t.Fatal(err)
	}
	if err := st.Open(specs); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = st.ServiceShutdown() })
	return st
}

// connect serves the tools on a random loopback port and connects a real MCP
// client over Streamable HTTP, as Claude Code would.
func connect(t *testing.T, deps Deps) *mcp.ClientSession {
	t.Helper()
	deps.Log = slog.New(slog.DiscardHandler)
	handler, err := NewHandler(deps)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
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

// call runs a tool and returns its structured result, or the error text when
// the call was refused (by the SDK's schema check or by the tool).
func call(t *testing.T, session *mcp.ClientSession, tool string, args any) (map[string]any, string) {
	t.Helper()
	result, err := session.CallTool(context.Background(), &mcp.CallToolParams{Name: tool, Arguments: args})
	if err != nil {
		return nil, err.Error()
	}
	if result.IsError {
		var texts []string
		for _, content := range result.Content {
			if text, ok := content.(*mcp.TextContent); ok {
				texts = append(texts, text.Text)
			}
		}
		return nil, strings.Join(texts, " ")
	}
	raw, _ := json.Marshal(result.StructuredContent)
	var out map[string]any
	if err := json.Unmarshal(raw, &out); err != nil {
		t.Fatal(err)
	}
	return out, ""
}

func mustCall(t *testing.T, session *mcp.ClientSession, tool string, args any) map[string]any {
	t.Helper()
	out, refusal := call(t, session, tool, args)
	if refusal != "" {
		t.Fatalf("%s refused: %s", tool, refusal)
	}
	return out
}

// mustRefuse asserts the call was refused with a message containing want.
func mustRefuse(t *testing.T, session *mcp.ClientSession, tool string, args any, want string) {
	t.Helper()
	_, refusal := call(t, session, tool, args)
	if refusal == "" {
		t.Fatalf("%s accepted %v; want a refusal mentioning %q", tool, args, want)
	}
	if !strings.Contains(refusal, want) {
		t.Fatalf("%s refusal %q doesn't mention %q", tool, refusal, want)
	}
}

func count(t *testing.T, st *store.Service, collection string) int {
	t.Helper()
	n, err := st.Count(collection, nil)
	if err != nil {
		t.Fatal(err)
	}
	return n
}

func toText(value any) string {
	raw, _ := json.Marshal(value)
	return string(raw)
}
