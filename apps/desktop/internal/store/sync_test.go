package store

import (
	"path/filepath"
	"testing"
	"time"

	"github.com/tigawanna/locally-first/packages/event-sourced-go/mocksync"
)

func TestSyncTrimsWatermarksOfDeletedRows(t *testing.T) {
	backend := mocksync.New(mocksync.WithBackendID("test"))
	service := NewService(filepath.Join(t.TempDir(), "sync.db"), backend, nil)
	if err := service.Open(specs); err != nil {
		t.Fatal(err)
	}
	defer service.ServiceShutdown()

	if err := service.Apply([]Op{
		{Type: OpInsert, Collection: "resumeSkill", Key: "keep", Row: map[string]any{"id": "keep", "name": "Go"}},
		{Type: OpInsert, Collection: "resumeSkill", Key: "drop", Row: map[string]any{"id": "drop", "name": "Perl"}},
	}); err != nil {
		t.Fatal(err)
	}
	if summary, err := service.Sync(false); err != nil || summary.Pushed != 2 {
		t.Fatalf("first sync: %+v %v", summary, err)
	}
	if err := service.Apply([]Op{{Type: OpDelete, Collection: "resumeSkill", Key: "drop"}}); err != nil {
		t.Fatal(err)
	}
	if summary, err := service.Sync(false); err != nil || summary.Pushed != 1 {
		t.Fatalf("second sync: %+v %v", summary, err)
	}

	db, err := service.current()
	if err != nil {
		t.Fatal(err)
	}
	// Maintenance runs in the background after the sync completes.
	var keys []string
	for attempt := 0; attempt < 100; attempt++ {
		keys = watermarkKeys(t, db)
		if len(keys) == 1 {
			break
		}
		time.Sleep(20 * time.Millisecond)
	}
	if len(keys) != 1 || keys[0] != "keep" {
		t.Fatalf("watermarks after sync = %v, want only the live row", keys)
	}
}

func watermarkKeys(t *testing.T, db *opened) []string {
	t.Helper()
	rows, err := db.pool.Query("SELECT key FROM es_rowversions WHERE collection_id = 'resumeSkill' ORDER BY key")
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var keys []string
	// rows.Next() returns false both at the end of the results AND when
	// reading the next row fails, so a bare loop can't tell "done" from
	// "broke halfway". rows.Err() after the loop says which one happened.
	for rows.Next() {
		var key string
		if err := rows.Scan(&key); err != nil {
			t.Fatal(err)
		}
		keys = append(keys, key)
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	return keys
}
