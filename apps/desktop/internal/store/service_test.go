package store

import (
	"path/filepath"
	"testing"
)

var specs = []CollectionSpec{{ID: "resume"}, {ID: "resumeSkill"}, {ID: "settings", LocalOnly: true}}

func openTestService(t *testing.T, path string) *Service {
	t.Helper()
	service := NewService(path, nil, nil)
	if err := service.Open(specs); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = service.ServiceShutdown() })
	return service
}

func TestApplyListHistoryAndReopen(t *testing.T) {
	path := filepath.Join(t.TempDir(), "CraVfted", "local.db")
	service := openTestService(t, path)

	layout := map[string]any{"contacts": []any{"c1", "c2"}, "sections": []any{map[string]any{"key": "header", "enabled": true}}}
	err := service.Apply([]Op{
		{Type: OpInsert, Collection: "resume", Key: "r1", Row: map[string]any{"id": "r1", "userId": "u1", "name": "Frontend", "layout": layout, "updatedAt": 1765195200000}},
		{Type: OpInsert, Collection: "resumeSkill", Key: "s1", Row: map[string]any{"id": "s1", "name": "Go"}},
		{Type: OpInsert, Collection: "settings", Key: "app", Row: map[string]any{"id": "app", "syncEnabled": false}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := service.Apply([]Op{
		{Type: OpUpdate, Collection: "resume", Key: "r1", Row: map[string]any{"name": "Frontend ✓"}},
		{Type: OpDelete, Collection: "resumeSkill", Key: "s1"},
	}); err != nil {
		t.Fatal(err)
	}

	rows, err := service.List("resume")
	if err != nil || len(rows) != 1 {
		t.Fatalf("list resume: %v %v", rows, err)
	}
	if rows[0]["name"] != "Frontend ✓" {
		t.Fatalf("name = %v", rows[0]["name"])
	}
	if _, ok := rows[0]["layout"].(map[string]any); !ok {
		t.Fatalf("layout is %T, want an object", rows[0]["layout"])
	}

	history, err := service.History()
	if err != nil {
		t.Fatal(err)
	}
	// Local-only settings author no events; the skill's insert+delete nets to nothing.
	for _, entry := range history.Outbox {
		if entry.CollectionID == "settings" {
			t.Fatal("local-only collection authored an event")
		}
	}
	if len(history.Outbox) == 0 {
		t.Fatal("no outbox events")
	}
	forgot, err := service.Forget([]string{history.Outbox[0].EventID})
	if err != nil || forgot.Skipped != 1 {
		t.Fatalf("unsynced event must be kept: %+v %v", forgot, err)
	}

	// Data survives a restart.
	if err := service.ServiceShutdown(); err != nil {
		t.Fatal(err)
	}
	again := NewService(path, nil, nil)
	if err := again.Open(specs); err != nil {
		t.Fatal(err)
	}
	defer again.ServiceShutdown()
	rows, err = again.List("resume")
	if err != nil || len(rows) != 1 || rows[0]["name"] != "Frontend ✓" {
		t.Fatalf("after reopen: %v %v", rows, err)
	}
	settings, _ := again.List("settings")
	if len(settings) != 1 {
		t.Fatalf("local-only row lost: %v", settings)
	}
}

func TestUnknownCollectionAndNotOpen(t *testing.T) {
	if _, err := NewService(filepath.Join(t.TempDir(), "x.db"), nil, nil).List("resume"); err == nil {
		t.Fatal("list before open should fail")
	}
	service := openTestService(t, filepath.Join(t.TempDir(), "y.db"))
	if _, err := service.List("nope"); err == nil {
		t.Fatal("unknown collection should fail")
	}
	if err := service.Apply([]Op{{Type: OpUpdate, Collection: "resume", Key: "missing", Row: map[string]any{"name": "x"}}}); err == nil {
		t.Fatal("updating a missing row should fail")
	}
}
