package compaction

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/testdb"
)

type log struct {
	t    *testing.T
	db   *dbx.DB
	next int
}

func newLog(t *testing.T, users ...string) *log {
	db := testdb.Open(t)
	for _, user := range users {
		testdb.AddUser(t, db, user, "")
	}
	return &log{t: t, db: db}
}

// add stores one event; days is how long ago.
func (l *log) add(user, key, kind, payload string, days int) {
	l.t.Helper()
	l.next++
	_, err := l.db.NewQuery(`INSERT INTO sync_event
		(event_id, user_id, collection_id, type, key, payload, tx_id, client_id, schema_version, client_timestamp, server_timestamp)
		VALUES ({:id}, {:user}, 'resume', {:type}, {:key}, {:payload}::jsonb, 't', 'c', 1, 0, now() - {:days} * interval '1 day')`).
		Bind(dbx.Params{"id": fmt.Sprint("e", l.next), "user": user, "type": kind, "key": key, "payload": payload, "days": days}).Execute()
	if err != nil {
		l.t.Fatal(err)
	}
}

func (l *log) left(user string) string {
	l.t.Helper()
	var ids string
	err := l.db.NewQuery(`SELECT COALESCE(string_agg(event_id, ' ' ORDER BY global_seq), '') FROM sync_event WHERE user_id = {:user}`).
		Bind(dbx.Params{"user": user}).Row(&ids)
	if err != nil {
		l.t.Fatal(err)
	}
	return ids
}

func (l *log) run(options Options) Result {
	l.t.Helper()
	result, err := Run(context.Background(), l.db, options)
	if err != nil {
		l.t.Fatal(err)
	}
	return result
}

func full(key string) string { return fmt.Sprintf(`{"id":%q,"createdAt":1,"updatedAt":2}`, key) }

func TestRun(t *testing.T) {
	l := newLog(t, "ann", "ben")
	l.add("ann", "a", "insert", full("a"), 30)                // e1 goes: e2 states the row in full
	l.add("ann", "a", "update", full("a"), 20)                // e2 stays: the update after it is partial
	l.add("ann", "a", "update", `{"name":"x"}`, 10)           // e3 stays
	l.add("ann", "b", "insert", full("b"), 30)                // e4 goes: deleted since
	l.add("ann", "b", "delete", `{}`, 20)                     // e5 stays, so devices learn of it
	l.add("ann", "c", "insert", full("c"), 30)                // e6 goes, though its successor is new
	l.add("ann", "c", "update", full("c"), 1)                 // e7 stays
	l.add("ben", "a", "insert", full("a"), 1)                 // e8, e9: nothing is old enough
	l.add("ben", "a", "update", full("a"), 1)                 //
	l.add("ann", "d", "update", `{"id":1,"updatedAt":2}`, 30) // e10 stays: its row was never stated in full

	want := Result{Users: 1, Scanned: 8, Removed: 3, Reasons: Reasons{Superseded: 2, Deleted: 1}}
	check := func(got Result) {
		t.Helper()
		got.Before = 0
		if got != want {
			t.Fatalf("got %+v, want %+v", got, want)
		}
	}
	check(l.run(Options{DryRun: true}))
	if left := l.left("ann"); left != "e1 e2 e3 e4 e5 e6 e7 e10" {
		t.Fatalf("a dry run deleted something: %s", left)
	}
	check(l.run(Options{}))
	if left := l.left("ann"); left != "e2 e3 e5 e7 e10" {
		t.Fatalf("left %s", left)
	}
	if left := l.left("ben"); left != "e8 e9" {
		t.Fatalf("touched another user: %s", left)
	}
}

// After a run the checkpoint sits past a row's full event. A later partial
// update must still find it, and must not get it deleted.
func TestRunLooksBehindTheCheckpoint(t *testing.T) {
	l := newLog(t, "ann")
	l.add("ann", "a", "insert", full("a"), 30)
	l.run(Options{})
	l.add("ann", "a", "update", `{"name":"x"}`, 20)
	l.run(Options{})
	if left := l.left("ann"); left != "e1 e2" {
		t.Fatalf("left %s", left)
	}
	l.add("ann", "a", "update", full("a"), 10)
	l.run(Options{UserID: "ann"})
	l.add("ann", "a", "update", full("a"), 9)
	l.run(Options{})
	if left := l.left("ann"); left == "" {
		t.Fatal("nothing left of the row")
	}
}

func TestRunSkipsAUserWhoIsSyncing(t *testing.T) {
	l := newLog(t, "ann")
	l.add("ann", "a", "insert", full("a"), 30)
	l.add("ann", "a", "update", full("a"), 20)
	err := l.db.Transactional(func(tx *dbx.Tx) error {
		if _, err := tx.NewQuery(`SELECT pg_advisory_xact_lock(hashtext('ajr:user:ann'))`).Execute(); err != nil {
			return err
		}
		if result := l.run(Options{}); result.Removed != 0 {
			t.Errorf("removed %d events under a held lock", result.Removed)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if result := l.run(Options{}); result.Removed != 1 {
		t.Errorf("removed %d once the lock was free, want 1", result.Removed)
	}
}

func TestRetentionIsNeverUnderAnHour(t *testing.T) {
	if got := (Options{Retention: time.Second}).normalized().Retention; got != time.Hour {
		t.Errorf("got %s", got)
	}
}
