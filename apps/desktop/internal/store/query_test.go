package store

import (
	"path/filepath"
	"testing"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

func TestQueryCountGetAndChangeEvents(t *testing.T) {
	service := NewService(filepath.Join(t.TempDir(), "q.db"), nil, nil)
	var changes []es.Change
	service.emit = func(change es.Change) { changes = append(changes, change) }
	if err := service.Open(specs); err != nil {
		t.Fatal(err)
	}
	defer service.ServiceShutdown()

	ops := []Op{}
	for index, name := range []string{"Go", "TypeScript", "React", "go-kit"} {
		ops = append(ops, Op{Type: OpInsert, Collection: "resumeSkill", Key: name,
			Row: map[string]any{"id": name, "name": name, "sortOrder": index}})
	}
	if err := service.Apply(ops); err != nil {
		t.Fatal(err)
	}
	if len(changes) != 4 {
		t.Fatalf("want 4 change events, got %d", len(changes))
	}
	if changes[0].Collection != "resumeSkill" || changes[0].Origin != "local" {
		t.Fatalf("unexpected change: %+v", changes[0])
	}

	rows, err := service.Query("resumeSkill", es.Query{
		Where:   &es.Filter{Field: "name", Op: es.OpILike, Value: "go%"},
		OrderBy: []es.OrderTerm{{Field: "sortOrder", Desc: true}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 2 || rows[0]["id"] != "go-kit" || rows[1]["id"] != "Go" {
		t.Fatalf("query rows = %v", rows)
	}
	total, err := service.Count("resumeSkill", &es.Filter{Field: "sortOrder", Op: es.OpGte, Value: 2})
	if err != nil || total != 2 {
		t.Fatalf("count = %d %v", total, err)
	}
	row, err := service.Get("resumeSkill", "React")
	if err != nil || row["name"] != "React" {
		t.Fatalf("get = %v %v", row, err)
	}
	missing, err := service.Get("resumeSkill", "nope")
	if err != nil || missing != nil {
		t.Fatalf("missing get = %v %v", missing, err)
	}
	if _, err := service.Query("nope", es.Query{}); err == nil {
		t.Fatal("unknown collection should fail")
	}
}
