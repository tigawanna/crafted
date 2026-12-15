package embeddings

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"github.com/tigawanna/crafted/apps/desktop/internal/store"
)

// TestRealModelSearch runs the whole path on a real EmbeddingGemma bundle:
// manager → 256-dim vectors → store → semantic search. It needs the bundle:
//
//	CRAVFTED_EMBEDDING_TEST_MODEL=/path/to/embeddinggemma-2-text-270m.litertlm go test ./internal/embeddings -run RealModel
func TestRealModelSearch(t *testing.T) {
	bundle := os.Getenv("CRAVFTED_EMBEDDING_TEST_MODEL")
	if bundle == "" {
		t.Skip("set CRAVFTED_EMBEDDING_TEST_MODEL to a .litertlm bundle to run this test")
	}
	ctx := context.Background()
	manager := NewEmbeddingModelManager(EmbeddingModelManagerOptions{
		Catalog:   []EmbeddingModelDescriptor{CustomEmbeddingModelDescriptor(bundle)},
		ModelsDir: filepath.Join(t.TempDir(), "models"),
	})
	defer manager.Close()
	if !manager.Ready() {
		t.Fatal("a local bundle should be ready without a download")
	}
	vector, err := manager.Embed(ctx, "hello")
	if err != nil {
		t.Fatal(err)
	}
	if len(vector) != Dims {
		t.Fatalf("vector has %d dims, want %d", len(vector), Dims)
	}

	s := openStore(t)
	apply(t, s,
		store.Op{Type: store.OpInsert, Collection: "job", Key: "j1", Row: map[string]any{
			"id": "j1", "company": "Acme", "title": "Backend engineer", "description": "Build payment APIs in Go", "status": "saved", "updatedAt": 1}},
		store.Op{Type: store.OpInsert, Collection: "resumeProject", Key: "p1", Row: map[string]any{
			"id": "p1", "name": "Sourdough journal", "description": "Tracking bread baking, flour and fermentation"}},
	)
	ix := NewIndexer(IndexerOptions{Store: s, Models: manager})
	ix.pass(ctx, collectionIDs(), false)
	if status := ix.Status(); status.Error != "" || status.Done != 2 {
		t.Fatalf("status = %+v", status)
	}
	hits, err := ix.search(ctx, "baking bread at home", 2)
	if err != nil {
		t.Fatal(err)
	}
	if len(hits) != 2 || hits[0].Key != "p1" {
		t.Fatalf("hits = %+v", hits)
	}
	t.Logf("bread query: %s %.3f, %s %.3f", hits[0].Key, hits[0].Distance, hits[1].Key, hits[1].Distance)
}
