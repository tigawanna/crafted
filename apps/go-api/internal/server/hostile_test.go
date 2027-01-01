package server

import (
	"encoding/json"
	"fmt"
	"maps"
	"net/http/httptest"
	"net/url"
	"slices"
	"strings"
	"testing"

	"github.com/tigawanna/crafted/apps/go-api/internal/testdb"
)

// hostileText are values people and scanners put where a name or id belongs.
var hostileText = []string{
	"", " ", "\x00", "a\x00b", "\xff\xfe", "\u202e\u200b", "💥", "'", `"`, `\`, "%", "_", "$1", "{:user}", "[[id]]",
	"'; DROP TABLE sync_event; --", "../../etc/passwd", "null", "undefined", "NaN", "-1", "0", "1e309", "0x10",
	"9223372036854775807", "9223372036854775808", "-9223372036854775809", "99999999999999999999999999",
	strings.Repeat("a", 5000), strings.Repeat("é", 300),
}

// hostileJSON are raw values for a body field, most of them the wrong type.
var hostileJSON = []string{
	`null`, `true`, `0`, `-1`, `1.5`, `1e400`, `9223372036854775807`, `9223372036854775808`, `-9223372036854775808`,
	`""`, `" "`, `"\u0000"`, `"a\u0000b"`, `"\ud800"`, `"'; DROP TABLE x; --"`, `"{:id}"`, `[]`, `[null]`, `{}`, `{"a":{"b":[]}}`,
	"\"\xff\"", `"` + strings.Repeat("x", 3000) + `"`, strings.Repeat("[", 9000) + strings.Repeat("]", 9000),
}

// wholeBodies replace the body altogether.
var wholeBodies = []string{"", " ", "{", "null", "[]", "{}", "0", `"x"`, "\xef\xbb\xbf{}", "{}{}", "<xml/>", strings.Repeat("[", 100_000)}

// goodBodies is one accepted body per route that reads one. The test swaps a
// hostile value into each field in turn, so the others get past their checks.
var goodBodies = map[string]map[string]string{
	"POST /api/auth/desktop/code":                   {"codeChallenge": `"` + strings.Repeat("a", 43) + `"`, "redirectUri": `"cravfted://auth/callback"`},
	"POST /api/auth/desktop/token":                  {"code": `"` + strings.Repeat("a", 43) + `"`, "codeVerifier": `"` + strings.Repeat("a", 43) + `"`, "redirectUri": `"cravfted://auth/callback"`},
	"POST /api/waitlist":                            {"email": `"new@example.test"`, "name": `"New"`, "consent": `true`, "source": `"landing"`, "website": `""`},
	"POST /api/credits/checks":                      {"action": `"create"`},
	"POST /api/public-resumes":                      {"sourceResumeId": `"r1"`, "title": `"CV"`, "document": resumeDocument("x")},
	"POST /api/public-resumes/unpublish":            {"sourceResumeId": `"r1"`},
	"PATCH /api/public-resumes/{id}":                {"title": `"CV"`},
	"PATCH /api/admin/waitlist/entries/{id}":        {"status": `"joined"`, "userId": `"ann"`, "notes": `"n"`},
	"POST /api/admin/credits/{userId}/grants":       {"amount": `1`, "reason": `"r"`},
	"PATCH /api/admin/credits/{userId}":             {"bucket": `"bonus"`, "amount": `1`, "reason": `"r"`},
	"POST /api/admin/event-log/squash":              {"userId": `"ann"`, "retentionMs": `0`, "dryRun": `true`},
	"POST /api/admin/tables/{table}/truncate":       {"confirm": `"no"`, "cutoff": `{"column":"created_at","before":1}`},
	"PATCH /api/admin/tables/{table}/rows/{rowKey}": {"values": `{"name":"x"}`},
	"POST /api/sync/events":                         {}, // its own test: push_edges_test.go
}

// queryNames is what each route reads from its query string.
var queryNames = map[string][]string{
	"GET /api/sync/events":                   {"since"},
	"GET /api/credits/ledger":                {"page", "perPage"},
	"GET /api/public-resumes/mine":           {"sourceResumeId"},
	"GET /api/public-resumes":                {"limit", "offset", "keyword"},
	"GET /api/admin/waitlist":                {"q", "status", "hasAccount", "page", "perPage"},
	"GET /api/admin/credits/{userId}/ledger": {"page", "perPage"},
	"GET /api/admin/events":                  {"userId", "collectionId", "q", "type", "applied", "sort", "page", "pageSize"},
	"GET /api/admin/events/collections":      {"userId", "collectionId", "q", "type", "applied"},
	"GET /api/admin/tables/{table}":          {"q", "page", "pageSize"},
	"GET /api/admin/tables/{table}/truncate": {"column", "before"},
}

func object(fields map[string]string) string {
	var parts []string
	for _, name := range slices.Sorted(maps.Keys(fields)) {
		parts = append(parts, fmt.Sprintf("%q:%s", name, fields[name]))
	}
	return "{" + strings.Join(parts, ",") + "}"
}

// checkAnswer holds for every request there is, however broken: the server
// never crashes or blames itself, and never shows its insides.
func checkAnswer(t *testing.T, sent string, status int, body string) {
	t.Helper()
	if len(sent) > 200 {
		sent = sent[:200] + "…"
	}
	if status >= 500 || status < 200 {
		t.Errorf("%q\n  got %d %.200s", sent, status, body)
	}
	for _, inside := range []string{"pgx", "goroutine", "dbx", "json: cannot", "sql:"} {
		if strings.Contains(body, inside) {
			t.Errorf("%q\n  the answer shows internals (%s): %.200s", sent, inside, body)
		}
	}
	if status < 400 || strings.HasPrefix(body, "404 page") || strings.HasPrefix(body, "Method Not") || strings.HasPrefix(body, "Bad Request") {
		return // the last three are written by Go's own router
	}
	var problem errorBody
	if err := json.Unmarshal([]byte(body), &problem); err != nil || problem.StatusCode != status || problem.Message == "" {
		t.Errorf("%q\n  %d without a proper error body: %.200s", sent, status, body)
	}
}

func TestHostileInput(t *testing.T) {
	a := newAPI(t)
	makeAdmin(t, a, "boss")
	testdb.AddUser(t, a.db, "ann", "pro")

	for _, route := range (&Server{}).routes() {
		t.Run(strings.ReplaceAll(route.pattern, "/", "."), func(t *testing.T) {
			t.Parallel()
			a := a
			a.t = t
			method, pattern, _ := strings.Cut(route.pattern, " ")
			plain := strings.NewReplacer("{table}", "user", "{rowKey}", "x", "{userId}", "ann", "{id}", "x").Replace(pattern)
			sent := 0
			try := func(target, body string) {
				if sent%4 == 0 { // the smallest budget on any route is 5 a minute
					a = a.restarted()
				}
				sent++
				status, answer := a.call(method, target, "boss", body)
				checkAnswer(t, method+" "+target+" "+body, status, answer)
			}
			good := object(goodBodies[route.pattern])

			for _, value := range hostileText {
				for _, name := range []string{"{table}", "{rowKey}", "{userId}", "{id}"} {
					if strings.Contains(pattern, name) {
						target := strings.Replace(pattern, name, url.PathEscape(value), 1)
						try(strings.NewReplacer("{table}", "user", "{rowKey}", "x").Replace(target), good)
					}
				}
				for _, name := range queryNames[route.pattern] {
					// The others stay valid, so the route gets as far as this one.
					query := url.Values{"sort": {"seq-desc"}, "column": {"created_at"}, "before": {"1"}}
					query.Set(name, value)
					try(plain+"?"+query.Encode(), "")
				}
			}
			if method == "GET" {
				try(plain, "")
				return
			}
			for _, body := range wholeBodies {
				try(plain, body)
			}
			for name := range goodBodies[route.pattern] {
				for _, value := range hostileJSON {
					fields := maps.Clone(goodBodies[route.pattern])
					fields[name] = value
					try(plain, object(fields))
				}
			}
		})
	}
}

// Every route that takes a body is in goodBodies, so a new one cannot be forgotten.
func TestHostileInputCoversEveryBody(t *testing.T) {
	noBody := []string{"POST /api/waitlist/claim", "POST /api/public-resumes/{id}/unpublish"}
	for _, route := range (&Server{}).routes() {
		method, _, _ := strings.Cut(route.pattern, " ")
		if _, listed := goodBodies[route.pattern]; !listed && (method == "POST" || method == "PATCH") && !slices.Contains(noBody, route.pattern) {
			t.Errorf("add a good body for %s", route.pattern)
		}
	}
}

func TestOddRequests(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "pro", "pro")
	for _, method := range []string{"HEAD", "PUT", "TRACE", "CONNECT", "BREW", "OPTIONS"} {
		request := httptest.NewRequest(method, "/api/sync/events", nil)
		request.Header.Set("X-Test-User", "pro")
		response := httptest.NewRecorder()
		a.handler.ServeHTTP(response, request)
		if response.Code >= 500 {
			t.Errorf("%s: %d", method, response.Code)
		}
	}
	for _, path := range []string{"/", "//api/sync/events", "/api/sync/events/", "/API/sync/events", "/api/../api/admin/stats", "/api/sync%2Fevents", "/api/admin"} {
		status, body := a.call("GET", path, "pro", "")
		checkAnswer(t, path, status, body)
		if status == 200 {
			t.Errorf("%s was answered: %.100s", path, body)
		}
	}
}
