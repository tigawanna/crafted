package store

import (
	"context"
	"math"
	"path/filepath"
	"testing"
)

func TestSimilarRanksJoinsAndSkipsStaleEmbeddings(t *testing.T) {
	service := openTestService(t, filepath.Join(t.TempDir(), "vec.db"))
	if err := service.Apply([]Op{
		{Type: OpInsert, Collection: "resumeSkill", Key: "go", Row: map[string]any{"id": "go", "name": "Go"}},
		{Type: OpInsert, Collection: "resumeSkill", Key: "rust", Row: map[string]any{"id": "rust", "name": "Rust"}},
		{Type: OpInsert, Collection: "resumeSkill", Key: "css", Row: map[string]any{"id": "css", "name": "CSS"}},
	}); err != nil {
		t.Fatal(err)
	}
	vectors := map[string][]float32{
		"go":     {1, 0, 0},
		"rust":   {0.8, 0.2, 0},
		"css":    {0, 0, 1},
		"orphan": {1, 0, 0},    // no row with this key: must never show up
		"wide":   {1, 0, 0, 0}, // other length: must be skipped, not fail the query
	}
	for key, vector := range vectors {
		if err := service.PutEmbedding("resumeSkill", key, vector); err != nil {
			t.Fatalf("put %s: %v", key, err)
		}
	}

	matches, err := service.Similar("resumeSkill", []float32{1, 0, 0}, 2)
	if err != nil {
		t.Fatal(err)
	}
	if len(matches) != 2 || matches[0].Key != "go" || matches[1].Key != "rust" {
		t.Fatalf("matches = %+v", matches)
	}
	if matches[0].Row["name"] != "Go" || matches[0].Distance > 1e-6 {
		t.Fatalf("first match = %+v", matches[0])
	}

	// Replacing a vector moves the row; deleting a row hides its embedding.
	if err := service.PutEmbedding("resumeSkill", "css", []float32{1, 0, 0}); err != nil {
		t.Fatal(err)
	}
	if err := service.Apply([]Op{{Type: OpDelete, Collection: "resumeSkill", Key: "go"}}); err != nil {
		t.Fatal(err)
	}
	matches, err = service.Similar("resumeSkill", []float32{1, 0, 0}, 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(matches) != 2 || matches[0].Key != "css" || matches[1].Key != "rust" {
		t.Fatalf("after replace + delete = %+v", matches)
	}
}

func TestPruneEmbeddingsDropsOrphans(t *testing.T) {
	service := openTestService(t, filepath.Join(t.TempDir(), "prune.db"))
	if err := service.Apply([]Op{{Type: OpInsert, Collection: "resume", Key: "r1", Row: map[string]any{"id": "r1", "userId": "u1", "name": "Main"}}}); err != nil {
		t.Fatal(err)
	}
	for _, key := range []string{"r1", "gone"} {
		if err := service.PutEmbedding("resume", key, []float32{1, 2}); err != nil {
			t.Fatal(err)
		}
	}
	db, err := service.current()
	if err != nil {
		t.Fatal(err)
	}
	if err := pruneEmbeddings(context.Background(), db); err != nil {
		t.Fatal(err)
	}
	var count int
	if err := db.pool.QueryRow("SELECT count(*) FROM " + embeddingsTable).Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 1 {
		t.Fatalf("embeddings after prune = %d, want 1", count)
	}
}

func TestEmbeddingInputValidation(t *testing.T) {
	service := openTestService(t, filepath.Join(t.TempDir(), "bad.db"))
	nan := float32(math.NaN())
	// A table-driven test: each case is a row, one loop checks them all.
	cases := []struct {
		name       string
		collection string
		vector     []float32
	}{
		{"unknown collection", "nope", []float32{1}},
		{"empty vector", "resume", nil},
		{"NaN", "resume", []float32{1, nan}},
	}
	for _, tc := range cases {
		if err := service.PutEmbedding(tc.collection, "k", tc.vector); err == nil {
			t.Errorf("PutEmbedding %s: want an error", tc.name)
		}
		if _, err := service.Similar(tc.collection, tc.vector, 5); err == nil {
			t.Errorf("Similar %s: want an error", tc.name)
		}
	}
}

func TestSimilarRanksARowByItsClosestChunk(t *testing.T) {
	ctx := context.Background()
	service := openTestService(t, filepath.Join(t.TempDir(), "chunks.db"))
	if err := service.Apply([]Op{
		{Type: OpInsert, Collection: "resumeSkill", Key: "long", Row: map[string]any{"id": "long", "name": "Long"}},
		{Type: OpInsert, Collection: "resumeSkill", Key: "short", Row: map[string]any{"id": "short", "name": "Short"}},
	}); err != nil {
		t.Fatal(err)
	}
	save := func(key string, vectors ...[]float32) { // variadic: any number of chunks
		t.Helper()
		if err := SaveEmbedding(ctx, service, "resumeSkill", key, EmbeddingState{Model: "m", ContentHash: key}, vectors); err != nil {
			t.Fatalf("save %s: %v", key, err)
		}
	}
	// The long row's second chunk is the one about the query.
	save("long", []float32{0, 0, 1}, []float32{1, 0, 0})
	save("short", []float32{0.8, 0.2, 0})

	matches, err := service.Similar("resumeSkill", []float32{1, 0, 0}, 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(matches) != 2 || matches[0].Key != "long" || matches[0].Distance > 1e-6 || matches[1].Key != "short" {
		t.Fatalf("matches = %+v", matches)
	}

	// Saving fewer chunks drops the old extra ones.
	save("long", []float32{0, 0, 1})
	matches, err = service.Similar("resumeSkill", []float32{1, 0, 0}, 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(matches) != 2 || matches[0].Key != "short" || matches[1].Key != "long" {
		t.Fatalf("after shrinking = %+v", matches)
	}
}
