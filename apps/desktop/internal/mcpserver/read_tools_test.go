package mcpserver

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/tigawanna/crafted/apps/desktop/internal/store"
)

func TestToolsAndHints(t *testing.T) {
	session := connect(t, Deps{Store: newTestStore(t)})
	tools, err := session.ListTools(context.Background(), nil)
	if err != nil {
		t.Fatal(err)
	}
	readOnly := map[string]bool{}
	for _, tool := range tools.Tools {
		readOnly[tool.Name] = tool.Annotations.ReadOnlyHint
	}
	for name, want := range map[string]bool{
		"list_collections": true, "query_collection": true, "get_rows": true, "semantic_search": true,
		"save_job": false, "save_resume": false, "write_rows": false,
	} {
		got, ok := readOnly[name]
		if !ok || got != want {
			t.Errorf("%s: listed=%v readOnly=%v, want readOnly=%v", name, ok, got, want)
		}
	}
}

func TestReadsWithoutAWindow(t *testing.T) {
	st := newTestStore(t)
	session := connect(t, Deps{Store: st})
	job := mustCall(t, session, "save_job", map[string]any{"title": "Go Engineer", "company": "Acme", "description": "Build services in Go."})

	listed := mustCall(t, session, "list_collections", map[string]any{})
	found := false
	for _, entry := range listed["collections"].([]any) {
		info := entry.(map[string]any)
		if info["name"] == "job" {
			found = info["rows"] == float64(1) && info["writable"] == true
		}
		if info["name"] == "settings" && info["writable"] != false {
			t.Error("settings must be listed as read-only")
		}
	}
	if !found {
		t.Fatalf("list_collections: want job with 1 row, got %v", listed)
	}

	queried := mustCall(t, session, "query_collection", map[string]any{
		"collection": "job", "where": map[string]any{"field": "company", "op": "ilike", "value": "ac%"},
	})
	rows := queried["rows"].([]any)
	if queried["total"] != float64(1) || rows[0].(map[string]any)["id"] != job["jobId"] {
		t.Fatalf("query_collection: got %v", queried)
	}
	if _, leaked := rows[0].(map[string]any)["searchableText"]; leaked {
		t.Error("searchableText should be hidden on read")
	}

	got := mustCall(t, session, "get_rows", map[string]any{"collection": "job", "ids": []string{job["jobId"].(string), "nope"}})
	if len(got["rows"].([]any)) != 1 || got["missing"].([]any)[0] != "nope" {
		t.Fatalf("get_rows: got %v", got)
	}
}

func TestBadQueriesAreRefused(t *testing.T) {
	session := connect(t, Deps{Store: newTestStore(t)})
	mustRefuse(t, session, "query_collection", map[string]any{"collection": "job", "where": map[string]any{"feild": "title"}}, "feild")
	mustRefuse(t, session, "query_collection", map[string]any{"collection": "nope"}, "unknown collection")
	mustRefuse(t, session, "semantic_search", map[string]any{"query": "go"}, "off")
}

func TestSettingsNeverShowTheAPIKey(t *testing.T) {
	st := newTestStore(t)
	err := st.Apply([]store.Op{{Type: store.OpInsert, Collection: "settings", Key: "app", Row: map[string]any{
		"id": "app", "theme": "dark", "language": "en", "syncEnabled": false, "aiApiKey": "sk-secret",
	}}})
	if err != nil {
		t.Fatal(err)
	}
	session := connect(t, Deps{Store: st})
	out := mustCall(t, session, "query_collection", map[string]any{"collection": "settings"})
	if strings.Contains(strings.ToLower(toText(out)), "sk-secret") {
		t.Fatalf("the API key leaked: %v", out)
	}
}

func TestRejectsBrowserOrigins(t *testing.T) {
	handler, err := NewHandler(Deps{Store: newTestStore(t)})
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, Path, strings.NewReader(`{}`))
	request.Header.Set("Origin", "https://evil.example")
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusForbidden {
		t.Fatalf("want 403, got %d", recorder.Code)
	}
}
