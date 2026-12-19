package tables

import (
	"context"
	"database/sql"
	"errors"
	"path/filepath"
	"testing"

	"github.com/liustack/sqlite"
	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

func openDB(t *testing.T) *sql.DB {
	t.Helper()
	// The store's driver, so the migrations run as they do in the app
	// (BEGIN IMMEDIATE, WAL).
	db, err := sqlite.Open(filepath.Join(t.TempDir(), "local.db"))
	if err != nil {
		t.Fatal(err)
	}
	// t.Cleanup runs after the test (and its subtests) finish, like a defer
	// for the whole test.
	t.Cleanup(func() { _ = db.Close() })
	return db
}

func migrated(t *testing.T) (*Catalog, *sql.DB) {
	t.Helper()
	catalog, err := LoadCatalog()
	if err != nil {
		t.Fatal(err)
	}
	db := openDB(t)
	if err := catalog.Migrate(context.Background(), db); err != nil {
		t.Fatal(err)
	}
	return catalog, db
}

func TestMigrateIsIdempotent(t *testing.T) {
	catalog, db := migrated(t)
	if err := catalog.Migrate(context.Background(), db); err != nil {
		t.Fatalf("second run: %v", err)
	}
	var tables int
	if err := db.QueryRow(`SELECT COUNT(*) FROM sqlite_schema
		WHERE type = 'table' AND name IN ('resume', 'resume_ai_message', 'store_embedding_chunks')`).Scan(&tables); err != nil {
		t.Fatal(err)
	}
	if tables != 3 {
		t.Fatalf("want 3 tables, got %d", tables)
	}
}

func TestMigrateRefusesLegacyJSONLayout(t *testing.T) {
	catalog, err := LoadCatalog()
	if err != nil {
		t.Fatal(err)
	}
	db := openDB(t)
	if _, err := db.Exec(`CREATE TABLE resume (row_key TEXT PRIMARY KEY, payload TEXT NOT NULL)`); err != nil {
		t.Fatal(err)
	}
	if err := catalog.Migrate(context.Background(), db); !errors.Is(err, ErrLegacyLayout) {
		t.Fatalf("want ErrLegacyLayout, got %v", err)
	}
}

func skill(id, name string, order int) es.Payload {
	return es.Payload{
		"id": id, "userId": "u1", "name": name, "level": "", "sortOrder": order,
		"searchableText": "", "embedding": nil, "createdAt": 1, "updatedAt": 2,
	}
}

func TestPutGetMapsFieldsAndKinds(t *testing.T) {
	catalog, db := migrated(t)
	ctx := context.Background()
	table, ok, err := catalog.Table("assistantSkill", false)
	if !ok || err != nil {
		t.Fatalf("assistantSkill: ok=%v err=%v", ok, err)
	}
	row := es.Payload{
		"id": "a1", "userId": "u1", "name": "Tone", "body": "be brief",
		"scopes": []any{"chat", "cover"}, "isDefault": true, "builtinKey": nil,
		"searchableText": "", "embedding": []any{0.1}, "createdAt": 1, "updatedAt": 2,
	}
	if err := table.Put(ctx, db, row, es.PutUpsert); err != nil {
		t.Fatal(err)
	}
	got, err := table.Get(ctx, db, "a1")
	if err != nil {
		t.Fatal(err)
	}
	if got["isDefault"] != true {
		t.Errorf("isDefault = %#v, want true", got["isDefault"])
	}
	if scopes, _ := got["scopes"].([]any); len(scopes) != 2 || scopes[1] != "cover" {
		t.Errorf("scopes = %#v", got["scopes"])
	}
	if _, has := got["embedding"]; has {
		t.Error("derived embedding should not be stored in the row")
	}
	var userID string
	if err := db.QueryRow(`SELECT user_id FROM assistant_skill WHERE id = 'a1'`).Scan(&userID); err != nil || userID != "u1" {
		t.Fatalf("user_id column = %q, %v", userID, err)
	}

	if err := table.Put(ctx, db, es.Payload{"id": "a2", "nope": 1}, es.PutInsert); !errors.Is(err, es.ErrUnknownColumn) {
		t.Errorf("unknown field: want ErrUnknownColumn, got %v", err)
	}
	if err := table.Put(ctx, db, row, es.PutInsert); !errors.Is(err, es.ErrDuplicateKey) {
		t.Errorf("duplicate: want ErrDuplicateKey, got %v", err)
	}
	keys, err := table.Keys(ctx, db)
	if err != nil || len(keys) != 1 {
		t.Fatalf("keys = %v, %v", keys, err)
	}
}

func TestQueryUsesColumnsAndJSONPaths(t *testing.T) {
	catalog, db := migrated(t)
	ctx := context.Background()
	skills, _, _ := catalog.Table("resumeSkill", false)
	for _, row := range []es.Payload{skill("s1", "Go", 2), skill("s2", "SQL", 1), skill("s3", "CSS", 3)} {
		if err := skills.Put(ctx, db, row, es.PutUpsert); err != nil {
			t.Fatal(err)
		}
	}
	rows, err := skills.Query(ctx, db, es.Query{
		Where:   &es.Filter{Field: "sortOrder", Op: es.OpLte, Value: 2},
		OrderBy: []es.OrderTerm{{Field: "sortOrder"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 2 || rows[0]["name"] != "SQL" || rows[1]["name"] != "Go" {
		t.Fatalf("rows = %v", rows)
	}
	if total, err := skills.Count(ctx, db, &es.Filter{Field: "name", Op: es.OpILike, Value: "c%"}); err != nil || total != 1 {
		t.Fatalf("count = %d, %v", total, err)
	}
	if _, err := skills.Query(ctx, db, es.Query{Where: &es.Filter{Field: "nope", Op: es.OpEq, Value: 1}}); !errors.Is(err, es.ErrBadQuery) {
		t.Fatalf("unknown field: want ErrBadQuery, got %v", err)
	}

	resumes, _, _ := catalog.Table("resume", false)
	layout := map[string]any{"sections": []any{map[string]any{"key": "skills"}}}
	resume := es.Payload{
		"id": "r1", "userId": "u1", "name": "Main", "fullName": "", "headline": "", "description": "",
		"jobId": nil, "templateId": "classic", "layout": layout, "searchableText": "",
		"embeddingModel": nil, "createdAt": 1, "updatedAt": 2,
	}
	if err := resumes.Put(ctx, db, resume, es.PutUpsert); err != nil {
		t.Fatal(err)
	}
	found, err := resumes.Query(ctx, db, es.Query{
		Where: &es.Filter{Field: "layout.sections.0.key", Op: es.OpEq, Value: "skills"},
	})
	if err != nil || len(found) != 1 {
		t.Fatalf("json path query = %v, %v", found, err)
	}
}
