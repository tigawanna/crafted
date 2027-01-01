package server

import (
	"bytes"
	"fmt"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/tigawanna/crafted/apps/go-api/internal/testdb"
)

func TestTruncateTable(t *testing.T) {
	a := newAPI(t)
	makeAdmin(t, a, "boss")
	run(t, a, `INSERT INTO waitlist_entry (id, email, source, consent_at, status, created_at) VALUES
		('old', 'old@example.test', 'landing', now(), 'joined', now() - interval '1 day'),
		('new', 'new@example.test', 'landing', now(), 'joined', now())`)
	const path = "/api/admin/tables/waitlist_entry/truncate"
	hourAgo := time.Now().Add(-time.Hour).UnixMilli()
	cutoff := fmt.Sprintf(`{"column":"created_at","before":%d}`, hourAgo)

	status, body := a.call("GET", path, "boss", "")
	a.expect(200, `"mode":"direct"`)(status, body)
	a.expect(200, `"created_at"`)(status, body)
	a.expect(200, `"rows":2,"blockedBy":[],"cascades":[]`)(status, body)
	a.expect(200, `"rows":1`)(a.call("GET", fmt.Sprintf("%s?column=created_at&before=%d", path, hourAgo), "boss", ""))

	// Half a cutoff must never turn into "every row".
	for _, query := range []string{"?column=created_at", "?before=1", "?column=created_at&before=soon", "?column=email&before=1", "?column=x%22%3B--&before=1", "?column=created_at&before=9223372036854775807"} {
		a.expect(400, "")(a.call("GET", path+query, "boss", ""))
	}
	for body, message := range map[string]string{
		`{}`:                  "Type the table name",
		`{"confirm":"wrong"}`: "Type the table name",
		`{"confirm":"waitlist_entry","cutoff":{}}`:                                   "not a date column",
		`{"confirm":"waitlist_entry","cutoff":{"column":"created_at"}}`:              "before is required",
		`{"confirm":"waitlist_entry","cutoff":{"column":"created_at","before":"x"}}`: "not the JSON",
		`{"confirm":"waitlist_entry","cutoff":{"column":"email","before":1}}`:        "not a date column",
	} {
		a.expect(400, message)(a.call("POST", path, "boss", body))
	}
	a.expect(200, `"rows":2`)(a.call("GET", path, "boss", "")) // all of that deleted nothing

	a.expect(200, `{"mode":"direct","deleted":1}`)(a.call("POST", path, "boss", `{"confirm":"waitlist_entry","cutoff":`+cutoff+`}`))
	a.expect(200, `"new@example.test"`)(a.call("GET", "/api/admin/tables/waitlist_entry", "boss", ""))
	a.expect(200, `{"mode":"direct","deleted":1}`)(a.call("POST", path, "boss", `{"confirm":"waitlist_entry"}`))
	a.expect(404, "Unknown table")(a.call("POST", "/api/admin/tables/nope/truncate", "boss", `{"confirm":"nope"}`))
}

// Tables sync relies on are never emptied, directly or through a table they
// point at.
func TestTruncateKeepsSyncedData(t *testing.T) {
	a := newAPI(t)
	makeAdmin(t, a, "boss")
	testdb.AddUser(t, a.db, "ann", "pro")
	a.expect(200, "confirmed")(a.call("POST", "/api/sync/events", "ann", "["+resumeEvent("e1", "r1")+"]"))
	run(t, a, `INSERT INTO resume (id, user_id, name) VALUES ('r1', 'ann', 'CV')`)

	for _, table := range readOnlyTables(t, a) {
		path := "/api/admin/tables/" + table + "/truncate"
		a.expect(200, `"mode":"readonly"`)(a.call("GET", path, "boss", ""))
		a.expect(400, "read-only")(a.call("POST", path, "boss", `{"confirm":"`+table+`"}`))
	}

	const users = "/api/admin/tables/user/truncate"
	status, body := a.call("GET", users, "boss", "")
	a.expect(200, `"blockedBy":[{"table":"resume","column":"user_id","rows":1},{"table":"sync_event","column":"user_id","rows":1}]`)(status, body)
	a.expect(200, `{"table":"user_entitlement","column":"user_id","rows":2}`)(status, body) // go too
	if strings.Contains(body, "granted_by_user_id") || strings.Contains(body, "waitlist_entry") {
		t.Errorf("columns that are only emptied should not be listed: %s", body)
	}
	a.expect(400, "nothing was deleted")(a.call("POST", users, "boss", `{"confirm":"user"}`))
	a.expect(200, `"events":1`)(a.call("GET", "/api/admin/users", "boss", ""))
}

// readOnlyTables reads the names from the database, so a new synced table that
// nobody protected fails the test.
func readOnlyTables(t *testing.T, a api) []string {
	t.Helper()
	var names []string
	if err := a.db.NewQuery(`SELECT relname FROM pg_class WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace
		AND (relname LIKE 'sync\_%' AND relname <> 'sync_projection_charge' OR relname LIKE 'resume%' AND relname NOT LIKE 'resume\_ai%'
			OR relname IN ('job', 'cover_letter', 'saved_project', 'application_answer', 'assistant_skill'))`).Column(&names); err != nil {
		t.Fatal(err)
	}
	if len(names) != 24 {
		t.Fatalf("expected 24 tables, got %v", names)
	}
	return names
}

func TestTruncateIsLogged(t *testing.T) {
	a := newAPI(t)
	makeAdmin(t, a, "boss")
	var log bytes.Buffer
	before := slog.Default()
	t.Cleanup(func() { slog.SetDefault(before) }) // runs when the test ends
	slog.SetDefault(slog.New(slog.NewJSONHandler(&log, nil)))

	const path = "/api/admin/tables/waitlist_entry/truncate"
	a.expect(200, `"deleted":0`)(a.call("POST", path, "boss", `{"confirm":"waitlist_entry","cutoff":{"column":"created_at","before":5}}`))
	a.expect(400, "")(a.call("POST", path, "boss", `{"confirm":"hunter2"}`))
	for _, want := range []string{
		`"msg":"admin action succeeded"`, `"msg":"admin action failed"`, `"action":"truncate-table"`, `"actor":{"id":"boss"`,
		`"input":{"cutoff":{"column":"created_at","before":5},"table":"waitlist_entry"}`,
	} {
		if !strings.Contains(log.String(), want) {
			t.Errorf("the log has no %s:\n%s", want, log.String())
		}
	}
	if strings.Contains(log.String(), "hunter2") {
		t.Error("what the admin typed is in the log")
	}
}
