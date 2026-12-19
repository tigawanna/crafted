package store

import (
	"context"
	"path/filepath"
	"testing"
)

func TestStoredEmbeddingsPagesFiltersAndForgetsByModel(t *testing.T) {
	ctx := context.Background()
	service := openTestService(t, filepath.Join(t.TempDir(), "browse.db"))
	save := func(collection, key, model string, vector []float32) {
		t.Helper()
		if err := SaveEmbedding(ctx, service, collection, key, EmbeddingState{Model: model, ContentHash: key}, [][]float32{vector}); err != nil {
			t.Fatalf("save %s: %v", key, err)
		}
	}
	save("resumeSkill", "go", "gemma@256", []float32{1, 0.5, -0.25})
	save("resumeSkill", "rust", "gemma@256", []float32{0, 1, 0})
	save("resumeSkill", "css", "old@128", []float32{0, 0, 1})

	page, total, err := StoredEmbeddings(ctx, service, StoredEmbeddingFilter{Model: "gemma@256", Limit: 1, IncludeVectors: true})
	if err != nil {
		t.Fatal(err)
	}
	if total != 2 || len(page) != 1 || page[0].Dims != 3 || len(page[0].Vector) != 3 {
		t.Fatalf("page = %+v, total = %d", page, total)
	}
	// Without IncludeVectors the bytes stay in the database.
	page, _, err = StoredEmbeddings(ctx, service, StoredEmbeddingFilter{Limit: 10})
	if err != nil {
		t.Fatal(err)
	}
	if len(page) != 3 || page[0].Vector != nil {
		t.Fatalf("all = %+v", page)
	}
	// decodeVector reads back exactly what vec_f32 wrote.
	page, _, _ = StoredEmbeddings(ctx, service, StoredEmbeddingFilter{Model: "gemma@256", Limit: 10, IncludeVectors: true})
	for _, item := range page {
		if item.Key == "go" && (item.Vector[1] != 0.5 || item.Vector[2] != -0.25) {
			t.Fatalf("go vector = %v", item.Vector)
		}
	}

	counts, err := StoredModelCounts(ctx, service)
	if err != nil {
		t.Fatal(err)
	}
	if len(counts) != 2 || counts[0] != (StoredModelCount{Model: "gemma@256", Rows: 2}) {
		t.Fatalf("counts = %+v", counts)
	}

	if err := ForgetModelEmbeddings(ctx, service, "old@128"); err != nil {
		t.Fatal(err)
	}
	_, total, err = StoredEmbeddings(ctx, service, StoredEmbeddingFilter{Limit: 10})
	if err != nil {
		t.Fatal(err)
	}
	var vectors int
	if err := service.mustCurrent(t).pool.QueryRow(`SELECT count(*) FROM ` + embeddingsTable).Scan(&vectors); err != nil {
		t.Fatal(err)
	}
	if total != 2 || vectors != 2 {
		t.Fatalf("after forget: total = %d, vectors = %d", total, vectors)
	}
}

// mustCurrent returns the open database or fails the test.
func (s *Service) mustCurrent(t *testing.T) *opened {
	t.Helper()
	db, err := s.current()
	if err != nil {
		t.Fatal(err)
	}
	return db
}
