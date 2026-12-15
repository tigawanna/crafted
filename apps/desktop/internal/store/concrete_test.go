package store

import (
	"context"
	"path/filepath"
	"testing"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/desktop/internal/store/models"
)

// Rows go in through the engine (events) and come back through dbx into the
// generated structs: this checks dbx's SQLite dialect works on liustack and that
// nullable, boolean and JSON columns scan into their Go types.
func TestConcreteReadsScanIntoGeneratedStructs(t *testing.T) {
	service := NewService(filepath.Join(t.TempDir(), "concrete.db"), nil, nil)
	if err := service.Open([]CollectionSpec{{ID: "job"}, {ID: "assistantSkill"}}); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = service.ServiceShutdown() })
	if err := service.Apply([]Op{
		{Type: OpInsert, Collection: "job", Key: "a", Row: map[string]any{
			"id": "a", "company": "Acme", "description": "Go dev", "status": "saved",
			"hourlyMinCents": 5000, "updatedAt": 2,
		}},
		{Type: OpInsert, Collection: "job", Key: "b", Row: map[string]any{
			"id": "b", "company": "Beta", "description": "Rust dev", "status": "saved", "updatedAt": 3,
		}},
		{Type: OpInsert, Collection: "job", Key: "c", Row: map[string]any{
			"id": "c", "company": "Gamma", "description": "CSS", "status": "applied", "updatedAt": 1,
		}},
		{Type: OpInsert, Collection: "assistantSkill", Key: "s", Row: map[string]any{
			"id": "s", "name": "Tone", "scopes": []string{"resume", "job"}, "isDefault": true,
		}},
	}); err != nil {
		t.Fatal(err)
	}
	q, err := service.builder(context.Background())
	if err != nil {
		t.Fatal(err)
	}

	var jobs []models.Job
	err = q.Select().From(models.Job{}.TableName()).
		Where(dbx.HashExp{models.JobCols.Status: "saved"}).
		OrderBy(models.JobCols.UpdatedAt + " DESC").
		All(&jobs)
	if err != nil {
		t.Fatal(err)
	}
	if len(jobs) != 2 || jobs[0].ID != "b" || jobs[1].ID != "a" {
		t.Fatalf("jobs = %+v", jobs)
	}
	// A NULL column scans to a nil pointer; a value to a pointer at it.
	if jobs[0].HourlyMinCents != nil || jobs[1].HourlyMinCents == nil || *jobs[1].HourlyMinCents != 5000 {
		t.Fatalf("hourlyMinCents: b=%v a=%v", jobs[0].HourlyMinCents, jobs[1].HourlyMinCents)
	}

	var skill models.AssistantSkill
	err = q.Select().From(models.AssistantSkill{}.TableName()).
		Where(dbx.HashExp{models.AssistantSkillCols.ID: "s"}).
		One(&skill)
	if err != nil {
		t.Fatal(err)
	}
	if !skill.IsDefault || string(skill.Scopes) != `["resume","job"]` {
		t.Fatalf("skill = %+v (scopes %s)", skill, skill.Scopes)
	}

	// Aggregates scan into a struct shaped for the query.
	var counts []struct {
		Status string `db:"status"`
		Total  int    `db:"total"`
	}
	err = q.Select(models.JobCols.Status, "COUNT(*) AS total").
		From(models.Job{}.TableName()).
		GroupBy(models.JobCols.Status).
		OrderBy(models.JobCols.Status).
		All(&counts)
	if err != nil {
		t.Fatal(err)
	}
	if len(counts) != 2 || counts[0].Status != "applied" || counts[0].Total != 1 || counts[1].Total != 2 {
		t.Fatalf("counts = %+v", counts)
	}
}
