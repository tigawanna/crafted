package store

import (
	"path/filepath"
	"testing"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

func TestResetLocalDataWritesNoEventsAndKeepsSettings(t *testing.T) {
	service := openTestService(t, filepath.Join(t.TempDir(), "reset.db"))
	// Capture what the frontend would receive. ServiceStartup never runs in
	// tests, so emit is nil until we set it; this closure appends to changes.
	var changes []es.Change
	service.emit = func(change es.Change) { changes = append(changes, change) }

	writeSkills(t, service, "s1", "s2")
	if err := service.Apply([]Op{{Type: OpInsert, Collection: "settings", Key: "app", Row: map[string]any{"id": "app", "syncEnabled": true}}}); err != nil {
		t.Fatal(err)
	}
	changes = nil // only the reset's own notifications matter below

	result, err := service.ResetLocalData()
	if err != nil {
		t.Fatal(err)
	}
	if result.RemovedRows != 2 || result.DiscardedPending != 2 {
		t.Fatalf("reset = %+v, want 2 rows removed and the 2 unpushed inserts discarded", result)
	}
	history, err := service.History()
	if err != nil {
		t.Fatal(err)
	}
	if len(history.Outbox) != 0 || len(history.Inbox) != 0 {
		t.Fatalf("outbox %d, inbox %d after reset; a reset must not author events", len(history.Outbox), len(history.Inbox))
	}
	if rows, _ := service.List("resumeSkill"); len(rows) != 0 {
		t.Fatalf("skills after reset = %d, want 0", len(rows))
	}
	if rows, _ := service.List("settings"); len(rows) != 1 {
		t.Fatal("settings are local-only and must survive a reset")
	}
	reset := map[string]bool{}
	for _, change := range changes {
		if change.Type == ResetChange {
			reset[change.Collection] = true
		}
	}
	if !reset["resume"] || !reset["resumeSkill"] || reset["settings"] {
		t.Fatalf("reset notices = %v, want every synced collection and not settings", reset)
	}
}

func TestDiscardPendingKeepsRows(t *testing.T) {
	service := openTestService(t, filepath.Join(t.TempDir(), "discard.db"))
	writeSkills(t, service, "s1", "s2")
	discarded, err := service.DiscardPending(nil) // nil: every pending event
	if err != nil || discarded != 2 {
		t.Fatalf("discard = %d, %v; want 2, nil", discarded, err)
	}
	if status, _ := service.Status(); status.PendingCount != 0 {
		t.Fatalf("pending = %d, want 0", status.PendingCount)
	}
	if rows, _ := service.List("resumeSkill"); len(rows) != 2 {
		t.Fatal("discarding events must leave rows alone")
	}
}
