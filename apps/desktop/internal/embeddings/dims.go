package embeddings

import (
	"errors"
	"math"
)

// The search settings below are shared with Tangerine
// (apps/wails-desktop/internal/embeddings/search_settings.go) and measured
// in local-rag-evals (SPEC.md). Change them in both apps together.

// Dims is the length of every stored vector (owner decision, 04-03).
// EmbeddingGemma is trained Matryoshka-style: the first 256 of its 768
// numbers are a usable embedding on their own. On the benchmarks it costs
// about 1 point of nDCG@10 against 768, for a third of the disk and scan
// time. The store keeps dims per vector and the dims are part of the model
// key, so 512 later only needs a background re-index.
const Dims = 256

// DocFormat is part of the model key: it names how documents are written
// before embedding (documentPrefix, and chunking in chunk.go). Bump it when
// that format changes, so every row is embedded again. doc2: long rows are
// chunked, with the title on every chunk.
const DocFormat = "+doc2"

// MaxDistance drops semantic hits further than this cosine distance from the
// query (0 same, 1 unrelated). At 256 dims the hits that answer a query sit
// well inside it; it removes the "closest, but about something else" tail
// when nothing in the library matches.
const MaxDistance = 0.45

// ErrNotReady means no model is downloaded and active yet. errors.New makes
// a sentinel value: callers compare with errors.Is, which also sees through
// %w wrapping.
var ErrNotReady = errors.New("embeddings: no model downloaded and active")

// truncate keeps the first n numbers and scales them back to length 1, so
// cosine distance stays meaningful. A vector already n long (or shorter) is
// only re-normalized.
func truncate(vector []float32, n int) []float32 {
	// min is a builtin since Go 1.21. The slice expression shares the
	// backing array, so copy into a fresh slice we own.
	cut := make([]float32, min(n, len(vector)))
	copy(cut, vector)
	var sum float64
	for _, value := range cut {
		sum += float64(value) * float64(value)
	}
	if sum == 0 {
		return cut
	}
	scale := float32(1 / math.Sqrt(sum))
	for index := range cut {
		cut[index] *= scale
	}
	return cut
}
