package embeddings

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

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
	ix.pass(ctx, collectionIDs(), false, ReasonEdits)
	if status := ix.Status(); status.Error != "" || status.Done != 2 {
		t.Fatalf("status = %+v", status)
	}
	hits, err := ix.search(ctx, "baking bread at home", 2, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(hits) != 2 || hits[0].Key != "p1" {
		t.Fatalf("hits = %+v", hits)
	}
	t.Logf("bread query: %s %.3f, %s %.3f", hits[0].Key, hits[0].Distance, hits[1].Key, hits[1].Distance)

	// A body well past the 512-token window comes back in several chunks,
	// each with the title prefix in front.
	prefix := documentPrefix("Long job")
	body := strings.Repeat("Design and run the data platform for the finance team. ", 120)
	chunks := manager.ChunkDocument(ctx, prefix, body)
	if len(chunks) < 2 {
		t.Fatalf("got %d chunk(s) for a ~1.2k-token body", len(chunks))
	}
	for _, chunk := range chunks {
		if !strings.HasPrefix(chunk, prefix) {
			t.Fatalf("chunk without the title prefix: %.60q", chunk)
		}
	}
	t.Logf("long body: %d chunks", len(chunks))
}

// TestRealModelShortEncoderMatchesLong checks that running a short text on the
// shortest encoder signature gives the same vector as padding it to the
// longest one (the input mask hides padding), and reports the speed-up.
func TestRealModelShortEncoderMatchesLong(t *testing.T) {
	bundle := os.Getenv("CRAVFTED_EMBEDDING_TEST_MODEL")
	if bundle == "" {
		t.Skip("set CRAVFTED_EMBEDDING_TEST_MODEL to a .litertlm bundle to run this test")
	}
	ctx := context.Background()
	model := NewEmbeddingGemmaModel(EmbeddingGemmaOptions{ModelSource: bundle, WorkDir: t.TempDir()})
	defer model.Close()
	if err := model.Prepare(ctx); err != nil {
		t.Fatal(err)
	}
	const query = "baking bread at home"
	timed := func() ([]float32, time.Duration) {
		_, _ = model.EmbedQuery(ctx, query) // warm up this signature
		start := time.Now()
		vector, err := model.EmbedQuery(ctx, query)
		if err != nil {
			t.Fatal(err)
		}
		return vector, time.Since(start)
	}
	short, shortTime := timed()
	all := model.encoderLengths
	model.encoderLengths = all[len(all)-1:] // force the longest signature
	long, longTime := timed()
	model.encoderLengths = all

	var dot float64
	for i := range short {
		dot += float64(short[i]) * float64(long[i])
	}
	t.Logf("signatures %v; query on shortest %v, on %d tokens %v; cosine %.6f",
		sequences(all), shortTime, all[len(all)-1].sequence, longTime, dot)
	if dot < 0.999 {
		t.Fatalf("short and long encoders disagree: cosine %.6f", dot)
	}
}

func sequences(lengths []encoderLength) []int {
	out := make([]int, len(lengths))
	for i, length := range lengths {
		out[i] = length.sequence
	}
	return out
}
