package server

import (
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/tigawanna/crafted/apps/go-api/internal/testdb"
)

// The fuzz tests below need Postgres. `go test` runs their examples only;
// scripts/fuzz.sh lets Go make up new input for as long as you like, and saves
// anything that breaks the server in testdata/fuzz, where it stays a test.

// FuzzPush sends made-up edits and then reads them back. Whatever is sent, each
// edit gets one answer, and a confirmed edit comes back the way it was sent.
func FuzzPush(f *testing.F) {
	a := newAPI(f)
	testdb.AddUser(f, a.db, "pro", "pro")
	f.Add("e1", "key", `{"a":1}`, "insert", "resumeSkill", int64(1))
	f.Add("e2", "\x00", `{"a":"\u0000"}`, "delete", "resume", int64(-1))
	f.Add("e3", "💥", `{"a":1e999999,"b":"\ud800"}`, "update", "__sync_reset__", int64(1)<<62)
	f.Add("e4", "", `{"":{"a":[null,1.50,-0,12345678901234567890]}}`, "insert", "resumeSkill", int64(0))
	cursor := int64(0)
	f.Fuzz(func(t *testing.T, id, key, payload, kind, collection string, when int64) {
		if !json.Valid([]byte(payload)) {
			payload = `{}` // broken JSON is FuzzDecode's job; here it would hide the rest
		}
		a := a
		a.t = t
		a = a.restarted()
		edit, err := json.Marshal(map[string]any{
			"eventId": id, "key": key, "payload": json.RawMessage(payload), "type": kind, "collectionId": collection,
			"txId": "t", "clientId": "c", "schemaVersion": 1, "timestamp": when,
		})
		if err != nil {
			t.Skip()
		}
		status, body := a.call("POST", "/api/sync/events", "pro", "["+string(edit)+"]")
		checkAnswer(t, string(edit), status, body)
		if status != 200 {
			return
		}
		var result struct {
			Confirmed []struct{ GlobalSeq int64 }
			Failed    []struct{ Retryable bool }
		}
		if err := json.Unmarshal([]byte(body), &result); err != nil || len(result.Confirmed)+len(result.Failed) != 1 {
			t.Fatalf("one edit, but the answer is %s", body)
		}
		if len(result.Failed) == 1 && result.Failed[0].Retryable {
			t.Fatalf("the device would send this forever: %q\n%s", edit, body)
		}
		if len(result.Confirmed) == 0 || result.Confirmed[0].GlobalSeq <= cursor {
			return // refused, kept on the device, or an id this run already used
		}
		_, body = a.call("GET", fmt.Sprint("/api/sync/events?since=", cursor), "pro", "")
		page := readPage(t, body)
		cursor = result.Confirmed[0].GlobalSeq
		if len(page.Events) != 1 {
			t.Fatalf("stored one edit, got back %d", len(page.Events))
		}
		// Compare with what was on the wire: writing JSON replaces broken UTF-8.
		var sent struct {
			Key     string
			Payload json.RawMessage
		}
		if err := json.Unmarshal(edit, &sent); err != nil {
			t.Fatal(err)
		}
		if got := page.Events[0]; got.Key != sent.Key || !sameJSON(t, string(got.Payload), string(sent.Payload)) {
			t.Fatalf("sent %q\ngot key %q payload %s", edit, got.Key, got.Payload)
		}
	})
}

// FuzzRequests calls every route with a made-up path, query and body, as an
// admin, who can reach the most code. Nothing may end in a 500.
func FuzzRequests(f *testing.F) {
	a := newAPI(f)
	makeAdmin(f, a, "boss")
	routes := (&Server{}).routes()
	for i, route := range routes {
		f.Add(uint8(i), "x", "page=1&sort=seq-desc", object(goodBodies[route.pattern]))
	}
	f.Add(uint8(0), "\x00", "since=\xff", "[[[")
	f.Fuzz(func(t *testing.T, pick uint8, part, query, body string) {
		route := routes[int(pick)%len(routes)]
		method, pattern, _ := strings.Cut(route.pattern, " ")
		piece := url.PathEscape(part)
		target := strings.NewReplacer("{table}", piece, "{rowKey}", piece, "{userId}", piece, "{id}", piece).Replace(pattern)
		request := httptest.NewRequest(method, "/", strings.NewReader(body))
		address, err := url.Parse(target)
		if err != nil {
			t.Skip()
		}
		address.RawQuery = query // as sent: a raw query may be malformed
		request.URL = address
		request.Header.Set("X-Test-User", "boss")
		response := httptest.NewRecorder()
		a := a
		a.t = t
		a.restarted().handler.ServeHTTP(response, request)
		checkAnswer(t, route.pattern+" "+part+" ?"+query+" "+body, response.Code, strings.TrimSpace(response.Body.String()))
	})
}
