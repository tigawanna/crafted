package server

import (
	"encoding/json"
	"fmt"
	"math/big"
	"math/rand/v2"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/tigawanna/crafted/apps/go-api/internal/events"
	"github.com/tigawanna/crafted/apps/go-api/internal/testdb"
)

// skillEvent is an edit no résumé limit applies to. payload is raw JSON.
func skillEvent(id, key, payload string) string {
	return fmt.Sprintf(`{"eventId":%q,"collectionId":"resumeSkill","type":"insert","key":%q,"payload":%s,"txId":%q,"clientId":"c","schemaVersion":1,"timestamp":1}`, id, key, payload, id)
}

// noise is text Postgres cannot compress, so its full length reaches an index.
func noise(length int) string {
	const letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
	text := make([]byte, length)
	for i := range text {
		text[i] = letters[rand.IntN(len(letters))]
	}
	return string(text)
}

// pushed sends a batch and checks what holds for every accepted request: each
// edit gets exactly one answer, in confirmed or in failed.
func (a api) pushed(user string, batch ...string) events.PushResult {
	a.t.Helper()
	status, body := a.call("POST", "/api/sync/events", user, "["+strings.Join(batch, ",")+"]")
	if status != 200 {
		a.t.Fatalf("got %d %.300s", status, body)
	}
	var result events.PushResult
	if err := json.Unmarshal([]byte(body), &result); err != nil {
		a.t.Fatal(err)
	}
	if answers := len(result.Confirmed) + len(result.Failed); answers != len(batch) {
		a.t.Fatalf("%d edits got %d answers: %.300s", len(batch), answers, body)
	}
	return result
}

// An edit that can never be stored must be refused for good. Told to retry, the
// device would send it forever and never get to the edits queued behind it.
func TestUnstorableEditsAreNotRetried(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "pro", "pro")
	for name, bad := range map[string]string{
		"very long event id": skillEvent(noise(9000), "k", `{}`),
		"very long key":      skillEvent("long-key", noise(9000), `{}`),
		"null character":     skillEvent("nul", "k", `{"a":"\u0000"}`),
		"half a character":   skillEvent("half", "k", `{"a":"\ud800"}`),
		"broken UTF-8":       skillEvent("utf8", "k", "{\"a\":\"\xff\"}"),
		"number too large":   skillEvent("huge", "k", `{"a":1e999999}`),
	} {
		t.Run(name, func(t *testing.T) {
			a := a
			a.t = t
			result := a.pushed("pro", skillEvent("before "+name, "k", `{}`), bad, skillEvent("after "+name, "k", `{}`))
			if len(result.Confirmed) != 2 {
				t.Errorf("the good edits around it were held back: %+v", result.Failed)
			}
			for _, failure := range result.Failed {
				if failure.Retryable {
					t.Errorf("told to retry: %s %s", failure.Code, failure.Message)
				}
			}
		})
	}
}

func TestOddButValidEdits(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "pro", "pro")

	// The same edit twice in one batch is one edit.
	twice := a.pushed("pro", skillEvent("same", "k", `{}`), skillEvent("same", "k", `{}`))
	if len(twice.Confirmed) != 2 || twice.Confirmed[0] != twice.Confirmed[1] {
		t.Fatalf("got %+v", twice)
	}
	deep := strings.Repeat(`{"a":`, 9000) + "1" + strings.Repeat("}", 9000)
	payload := `{"deep":` + deep + `,"emoji":"👩‍🚀","rtl":"שלום","quote":"'; DROP TABLE x; --","bind":"{:user} [[id]] $1","big":12345678901234567890,"nested":{"a":[1,null,true]},"":"empty name"}`
	a.pushed("pro", skillEvent("rich", "ключ/%2F?#💥", payload))
	_, body := a.call("GET", "/api/sync/events", "pro", "")
	page := readPage(t, body)
	if len(page.Events) != 2 {
		t.Fatalf("got %.300s", body)
	}
	if got := page.Events[1]; got.Key != "ключ/%2F?#💥" || !sameJSON(t, string(got.Payload), payload) {
		t.Fatalf("came back changed: %s %.300s", got.Key, got.Payload)
	}
	a.expect(200, `"confirmed":[]`)(a.call("POST", "/api/sync/events", "pro", "[]"))
	// Anything after the list would be dropped without a word.
	a.expect(400, "not the JSON")(a.call("POST", "/api/sync/events", "pro", "[]["+skillEvent("lost", "k", "{}")+"]"))
	a.expect(200, `"events":[]`)(a.call("GET", "/api/sync/events?since=9223372036854775807", "pro", ""))
}

// The largest batch allowed, then the same with one bad edit in it, which the
// server has to find without trying every edit on its own.
func TestFullBatches(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "pro", "pro")
	batch := func(prefix string) []string {
		var edits []string
		for i := range maxBatch {
			edits = append(edits, skillEvent(fmt.Sprint(prefix, i), "k", `{}`))
		}
		return edits
	}
	a.expect(413, "Too many edits")(a.call("POST", "/api/sync/events", "pro", "["+strings.Join(append(batch("x"), skillEvent("x", "k", "{}")), ",")+"]"))
	good := batch("g")
	started := time.Now()
	if result := a.pushed("pro", good...); len(result.Failed) != 0 {
		t.Fatalf("%d of %d failed", len(result.Failed), len(good))
	}
	t.Logf("%d edits: %s", len(good), time.Since(started).Round(time.Millisecond))
	if order := columnText(t, a, `SELECT bool_and(event_id = 'g' || (position - 1))::text FROM (SELECT event_id, row_number() OVER (ORDER BY global_seq) AS position FROM sync_event) e`); order != "true" {
		t.Error("the edits were numbered out of order")
	}

	mixed := batch("m")
	mixed[len(mixed)/2] = skillEvent("bad", "k", `{"a":"\u0000"}`)
	started = time.Now()
	result := a.pushed("pro", mixed...)
	if len(result.Failed) != 1 || result.Failed[0].EventID != "bad" {
		t.Fatalf("%d of %d failed", len(result.Failed), len(mixed))
	}
	t.Logf("%d edits with a bad one: %s", len(mixed), time.Since(started).Round(time.Millisecond))
	// Postgres stamps each row with the transaction that wrote it.
	writes := columnText(t, a, `SELECT count(DISTINCT xmin::text)::text FROM sync_event WHERE event_id LIKE 'm%'`)
	if count, _ := strconv.Atoi(writes); count > 20 {
		t.Errorf("took %s transactions to store the rest", writes)
	}
}

// page is a pull as a device reads it.
type page struct {
	Events []struct {
		EventID string          `json:"eventId"`
		Key     string          `json:"key"`
		Payload json.RawMessage `json:"payload"`
	}
	Cursor string
}

func readPage(t testing.TB, body string) page {
	t.Helper()
	var read page
	if err := json.Unmarshal([]byte(body), &read); err != nil {
		t.Fatalf("%v in %.300s", err, body)
	}
	return read
}

// exact rewrites every number as a fraction, because Postgres may write 1e2 back
// as 100. It changes value in place where it can.
func exact(value any) any {
	switch value := value.(type) {
	case json.Number:
		if number, ok := new(big.Rat).SetString(value.String()); ok {
			return number.String()
		}
	case []any:
		for i := range value {
			value[i] = exact(value[i])
		}
	case map[string]any:
		for name := range value {
			value[name] = exact(value[name])
		}
	}
	return value
}

func sameJSON(t testing.TB, left, right string) bool {
	t.Helper()
	compact := func(text string) string {
		decoder := json.NewDecoder(strings.NewReader(text))
		decoder.UseNumber() // float64 would round big numbers on both sides and hide a loss
		var value any
		if err := decoder.Decode(&value); err != nil {
			t.Fatalf("%v in %.100s", err, text)
		}
		encoded, _ := json.Marshal(exact(value)) // writes object keys in sorted order
		return string(encoded)
	}
	return compact(left) == compact(right)
}
