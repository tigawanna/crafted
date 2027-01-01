package events

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"testing"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/testdb"
)

func edit(id, eventType, key string) Event {
	return Event{
		EventID: id, CollectionID: "resume", Type: eventType, Key: Key(key),
		Payload: json.RawMessage(fmt.Sprintf(`{"id":%q}`, key)),
		TxID:    id, ClientID: "test", SchemaVersion: 1, Timestamp: 1,
	}
}

func inCollection(event Event, collection string) Event {
	event.CollectionID = collection // event is a copy, so the caller's is unchanged
	return event
}

func push(t *testing.T, log Log, user string, limit int, batch ...Event) PushResult {
	t.Helper()
	result, err := log.Push(context.Background(), user, limit, batch)
	if err != nil {
		t.Fatal(err)
	}
	return result
}

// summary turns a result into text like "ok:a ok:b RESUME_LIMIT:c".
func summary(result PushResult) string {
	var parts []string
	for _, event := range result.Confirmed {
		parts = append(parts, "ok:"+event.EventID)
	}
	for _, failure := range result.Failed {
		parts = append(parts, failure.Code+":"+failure.EventID)
	}
	return strings.Join(parts, " ")
}

func expect(t *testing.T, result PushResult, want string) {
	t.Helper()
	if got := summary(result); got != want {
		t.Fatalf("got  %s\nwant %s", got, want)
	}
}

func TestPushAndPull(t *testing.T) {
	db := testdb.Open(t)
	testdb.AddUser(t, db, "ann", "pro")
	testdb.AddUser(t, db, "ben", "pro")
	log := Log{DB: db}

	withPrevious := edit("e2", "update", "r1")
	withPrevious.Previous = json.RawMessage(`{"id":"r1","name":"old"}`)
	first := push(t, log, "ann", 20, edit("e1", "insert", "r1"), withPrevious, inCollection(edit("e3", "insert", "s1"), "resumeSkill"))
	expect(t, first, "ok:e1 ok:e2 ok:e3")
	for i, event := range first.Confirmed[1:] {
		if event.GlobalSeq <= first.Confirmed[i].GlobalSeq {
			t.Fatalf("sequence numbers are not in batch order: %+v", first.Confirmed)
		}
	}
	// Sending the same batch again returns the same positions and stores nothing.
	if again := push(t, log, "ann", 20, edit("e1", "insert", "r1"), withPrevious); fmt.Sprint(again.Confirmed) != fmt.Sprint(first.Confirmed[:2]) {
		t.Fatalf("replay: got %+v", again)
	}

	page, err := log.Pull(context.Background(), "ann", 0)
	if err != nil {
		t.Fatal(err)
	}
	if len(page.Events) != 3 || page.HasMore || page.BackendID == "" {
		t.Fatalf("unexpected page: %+v", page)
	}
	if got := string(page.Events[1].Previous); !strings.Contains(got, `"old"`) || page.Events[0].Previous != nil {
		t.Fatalf("previous: %s / %s", page.Events[0].Previous, got)
	}
	if rest, _ := log.Pull(context.Background(), "ann", first.Confirmed[1].GlobalSeq); len(rest.Events) != 1 {
		t.Fatalf("cursor ignored: %+v", rest)
	}

	// Ownership: ben sees none of ann's events and cannot claim her event id.
	if other, _ := log.Pull(context.Background(), "ben", 0); len(other.Events) != 0 {
		t.Fatal("ben can read ann's events")
	}
	expect(t, push(t, log, "ben", 20, edit("e1", "update", "r1")), "EVENT_ID_TAKEN:e1")
}

func TestPushSortsOutCollections(t *testing.T) {
	db := testdb.Open(t)
	testdb.AddUser(t, db, "ann", "pro")
	result := push(t, Log{DB: db}, "ann", 20,
		inCollection(edit("chat", "insert", "c"), "resumeAiChat"),
		inCollection(edit("reset", "insert", "ann"), resetCollection),
		inCollection(edit("new", "insert", "n"), "madeUp"),
		inCollection(edit("job", "insert", "j"), "job"),
	)
	expect(t, result, "ok:chat ok:job RESERVED_COLLECTION:reset UNKNOWN_COLLECTION:new")
	for _, failure := range result.Failed {
		if failure.Retryable {
			t.Errorf("%s would block the device's queue forever", failure.Code)
		}
	}
}

func TestResumeLimit(t *testing.T) {
	db := testdb.Open(t)
	testdb.AddUser(t, db, "ann", "pro")
	testdb.AddUser(t, db, "ben", "pro")
	log := Log{DB: db}
	expect(t, push(t, log, "ann", 2, edit("1", "insert", "a"), edit("2", "insert", "b")), "ok:1 ok:2")

	// Only the extra résumé is refused; the bullet beside it is stored.
	refused := push(t, log, "ann", 2, inCollection(edit("3", "insert", "bullet"), "resumeExperienceBullet"), edit("4", "insert", "c"))
	expect(t, refused, "ok:3 RESUME_LIMIT:4")
	if refused.Failed[0].Retryable {
		t.Fatal("a retryable refusal would stop the device from sending anything else")
	}
	expect(t, push(t, log, "ben", 2, edit("5", "insert", "c")), "ok:5") // ann's résumés do not count against ben
	expect(t, push(t, log, "ann", 2, edit("6", "delete", "a"), edit("4", "insert", "c")), "ok:6 ok:4")
	// a's insert is already stored, so a repeat is confirmed even though its résumé is gone.
	expect(t, push(t, log, "ann", 2, edit("1", "insert", "a")), "ok:1")
	expect(t, push(t, log, "ann", 3, edit("7", "insert", "d")), "ok:7") // after an upgrade
}

func TestLastCreditGoesToOneDevice(t *testing.T) {
	db := testdb.Open(t)
	log := Log{DB: db}
	for round := range 10 {
		user := fmt.Sprintf("racer%d", round)
		testdb.AddUser(t, db, user, "pro")
		push(t, log, user, 2, edit(user+"-first", "insert", "first"))

		// Eight goroutines play eight devices. Each writes only its own slot of
		// results, so they share no memory and need no mutex.
		var devices sync.WaitGroup
		results := make([]PushResult, 8)
		for device := range results {
			// Go adds 1 to the counter before starting the goroutine and takes
			// it off when the function returns.
			devices.Go(func() {
				id := fmt.Sprintf("%s-%d", user, device)
				results[device], _ = log.Push(context.Background(), user, 2, []Event{edit(id, "insert", id)})
			})
		}
		devices.Wait() // blocks until the counter is back to 0
		stored, refused := 0, 0
		for _, result := range results {
			stored += len(result.Confirmed)
			refused += len(result.Failed)
		}
		if stored != 1 || refused != 7 {
			t.Fatalf("round %d: %d stored and %d refused, want 1 and 7", round, stored, refused)
		}
	}
}

func TestOneBadEditDoesNotBlockTheRest(t *testing.T) {
	db := testdb.Open(t)
	testdb.AddUser(t, db, "ann", "pro")
	bad := inCollection(edit("bad", "insert", "x"), "job")
	bad.Payload = json.RawMessage(`{"id":"x","note":"\u0000"}`) // valid JSON that jsonb refuses
	result := push(t, Log{DB: db}, "ann", 20, edit("before", "insert", "r1"), bad, edit("after", "update", "r1"))
	expect(t, result, "ok:before ok:after INVALID_EVENT:bad")
}

func TestPullPages(t *testing.T) {
	db := testdb.Open(t)
	testdb.AddUser(t, db, "ann", "pro")
	log := Log{DB: db}

	// Four rows of 1 MB: the fourth does not fit in a page.
	big := strings.Repeat("x", 1_000_000)
	for i := range 4 {
		event := inCollection(edit(fmt.Sprint("big", i), "insert", fmt.Sprint(i)), "job")
		event.Payload = json.RawMessage(`{"text":"` + big + `"}`)
		push(t, log, "ann", 20, event)
	}
	var small []Event
	for i := range pullLimit {
		small = append(small, inCollection(edit(fmt.Sprint("small", i), "insert", fmt.Sprint("s", i)), "job"))
	}
	push(t, log, "ann", 20, small...)

	var since int64
	var sizes []int
	for more := true; more; {
		page, err := log.Pull(context.Background(), "ann", since)
		if err != nil {
			t.Fatal(err)
		}
		sizes = append(sizes, len(page.Events))
		since, more = page.Events[len(page.Events)-1].GlobalSeq, page.HasMore
	}
	if fmt.Sprint(sizes) != "[3 200 1]" {
		t.Fatalf("page sizes: %v", sizes)
	}
}

func TestLogRebuildChangesBackendID(t *testing.T) {
	db := testdb.Open(t)
	testdb.AddUser(t, db, "ann", "pro")
	testdb.AddUser(t, db, "ben", "pro")
	log := Log{DB: db}
	before, err := log.backendID(context.Background(), "ann")
	if err != nil {
		t.Fatal(err)
	}
	err = db.Transactional(func(tx *dbx.Tx) error {
		_, err := insert(tx, "ann", []Event{inCollection(edit("reset", "insert", "ann"), resetCollection)})
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	after, _ := log.backendID(context.Background(), "ann")
	other, _ := log.backendID(context.Background(), "ben")
	if !strings.HasPrefix(after, before+":") || other != before {
		t.Fatalf("ann %q -> %q, ben %q", before, after, other)
	}
	if page, _ := log.Pull(context.Background(), "ann", 0); len(page.Events) != 0 {
		t.Fatal("the reset marker was sent to a device")
	}
}
