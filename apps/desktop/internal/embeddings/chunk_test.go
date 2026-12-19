package embeddings

import (
	"context"
	"strings"
	"testing"

	"github.com/tigawanna/crafted/apps/desktop/internal/store"
)

// words counts tokens as words, standing in for the model's tokenizer.
func words(s string) int { return len(strings.Fields(s)) }

func TestSplitTextFitsBudgetAndOverlaps(t *testing.T) {
	text := "one two three four five six seven eight nine ten"
	chunks := splitText(text, 4, 1, words)
	if len(chunks) < 3 {
		t.Fatalf("chunks = %q", chunks)
	}
	for _, chunk := range chunks {
		if words(chunk) > 4 {
			t.Fatalf("chunk %q is over the budget", chunk)
		}
	}
	// Every word survives, and neighbours share a word at the seam.
	if !strings.HasPrefix(chunks[0], "one") || !strings.HasSuffix(chunks[len(chunks)-1], "ten") {
		t.Fatalf("chunks = %q", chunks)
	}
	last := strings.Fields(chunks[0])
	if strings.Fields(chunks[1])[0] != last[len(last)-1] {
		t.Fatalf("no overlap between %q and %q", chunks[0], chunks[1])
	}
	if got := splitText("short", 4, 1, words); len(got) != 1 || got[0] != "short" {
		t.Fatalf("short text = %q", got)
	}
}

// chunkingEmbedder is fakeEmbedder plus ChunkDocument with a tiny window,
// so the indexer takes its chunking path. Embedding fakeEmbedder (a field
// with no name) gives chunkingEmbedder all of its methods.
type chunkingEmbedder struct {
	fakeEmbedder
}

func (c *chunkingEmbedder) ChunkDocument(_ context.Context, prefix, body string) []string {
	pieces := splitText(body, 4, 1, words)
	chunks := make([]string, len(pieces))
	for index, piece := range pieces {
		chunks[index] = prefix + piece
	}
	return chunks
}

func TestIndexerEmbedsEveryChunkOfALongRow(t *testing.T) {
	ctx := context.Background()
	s := openStore(t)
	apply(t, s, store.Op{Type: store.OpInsert, Collection: "job", Key: "j1", Row: map[string]any{
		"id": "j1", "company": "Acme", "title": "Engineer", "status": "saved", "updatedAt": 1,
		"description": "build dashboards for finance teams and later migrate the warehouse to columnar parquet storage"}})
	model := &chunkingEmbedder{}
	ix := NewIndexer(IndexerOptions{Store: s, Models: model, MaxDistance: noCutOff})
	ix.pass(ctx, collectionIDs(), false, ReasonEdits)
	if got := model.calls.Load(); got < 3 {
		t.Fatalf("embedded %d chunks, want one per chunk", got)
	}
	// The end of the description, past the first chunk, is still found.
	hits, err := ix.search(ctx, "columnar parquet storage", 5, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(hits) != 1 || hits[0].Key != "j1" {
		t.Fatalf("hits = %+v, want the job once", hits)
	}
}
