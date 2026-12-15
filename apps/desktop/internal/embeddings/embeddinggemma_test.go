package embeddings

import (
	"context"
	"math"
	"os"
	"strings"
	"testing"

	"github.com/vladimirvivien/litert-go/pkg/tensor"
)

func TestIsLitertLMBundleSource(t *testing.T) {
	tests := []struct {
		source string
		want   bool
	}{
		{"", false},
		{"/models/embeddinggemma-2-text-270m.litertlm", true},
		{"embeddinggemma-2-text-270m.litertlm", true},
		{"https://huggingface.co/litert-community/embeddinggemma-2-text-270m-litert-lm/resolve/main/embeddinggemma-2-text-270m.litertlm", true},
		{"https://example.com/model.litertlm?download=true", true},
		{"https://example.com/model.tflite", false},
		{"/models/model.tflite", false},
	}
	for _, test := range tests {
		if got := IsLitertLMBundleSource(test.source); got != test.want {
			t.Errorf("IsLitertLMBundleSource(%q) = %t, want %t", test.source, got, test.want)
		}
	}
}

func TestEmbeddingGemmaModelName(t *testing.T) {
	// Every bundle of the family shares the text tower, so swapping bundles
	// must not change the store key (otherwise every switch re-embeds).
	sources := []string{
		"",
		"/models/embeddinggemma-2-text-270m.litertlm",
		"https://huggingface.co/litert-community/embeddinggemma-2-740m-litert-lm/resolve/main/embeddinggemma-2-740m.litertlm?download=true",
	}
	for _, source := range sources {
		model := NewEmbeddingGemmaModel(EmbeddingGemmaOptions{ModelSource: source})
		if got := model.Model(); got != EmbeddingGemmaModelName {
			t.Errorf("Model() for %q = %q, want %q", source, got, EmbeddingGemmaModelName)
		}
	}
}

// TestEmbeddingGemmaBundle runs the real bundle end to end. It is opt-in
// because the file is 165 MB:
//
//	CRAVFTED_EMBEDDING_TEST_MODEL=/path/to/embeddinggemma.litertlm go test ./internal/embeddings -run EmbeddingGemma
//
// The LiteRT native library comes from LITERT_LIB or litert-go's shared cache.
func TestEmbeddingGemmaBundle(t *testing.T) {
	bundlePath := os.Getenv("CRAVFTED_EMBEDDING_TEST_MODEL")
	if bundlePath == "" {
		t.Skip("set CRAVFTED_EMBEDDING_TEST_MODEL to a .litertlm bundle to run this test")
	}
	model := NewEmbeddingGemmaModel(EmbeddingGemmaOptions{
		ModelSource: bundlePath,
		WorkDir:     t.TempDir(),
		// The smallest signature keeps the test fast; the pipeline is the
		// same at every length.
		SequenceLength: 128,
	})
	defer model.Close()

	ctx := context.Background()
	if err := model.Prepare(ctx); err != nil {
		t.Fatalf("prepare: %v", err)
	}
	if status := model.Status(); status.Phase != PhaseReady {
		t.Fatalf("status after prepare = %+v, want ready", status)
	}

	first, err := model.Embed(ctx, "a Go library for local text embeddings")
	if err != nil {
		t.Fatalf("embed: %v", err)
	}
	if len(first) != 768 {
		t.Fatalf("embedding has %d dims, want 768", len(first))
	}
	var norm float64
	for _, v := range first {
		norm += float64(v) * float64(v)
	}
	if math.Abs(math.Sqrt(norm)-1) > 1e-3 {
		t.Fatalf("embedding norm = %f, want 1", math.Sqrt(norm))
	}

	same, err := model.Embed(ctx, "a Go library for local text embeddings")
	if err != nil {
		t.Fatalf("embed again: %v", err)
	}
	unrelated, err := model.Embed(ctx, "sourdough bread recipe with a long fermentation")
	if err != nil {
		t.Fatalf("embed unrelated: %v", err)
	}
	repeated, err := tensor.CosineSimilarity(first, same)
	if err != nil {
		t.Fatal(err)
	}
	different, err := tensor.CosineSimilarity(first, unrelated)
	if err != nil {
		t.Fatal(err)
	}
	t.Logf("cosine(repeated)=%.4f cosine(unrelated)=%.4f", repeated, different)
	if repeated < 0.999 {
		t.Fatalf("the same text embedded differently: cosine = %f", repeated)
	}
	if different >= repeated {
		t.Fatalf("unrelated text is as close as the same text: %f >= %f", different, repeated)
	}

	// Longer than the 128-token signature: the document is truncated, not
	// rejected.
	long := strings.Repeat("A cover letter with many words. ", 200)
	if _, err := model.Embed(ctx, long); err != nil {
		t.Fatalf("embed long text: %v", err)
	}
}
