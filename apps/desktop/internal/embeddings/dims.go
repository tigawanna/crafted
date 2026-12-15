package embeddings

import (
	"errors"
	"math"
)

// Dims is the length of every stored vector (owner decision, 04-03).
// EmbeddingGemma is trained Matryoshka-style: the first 256 of its 768
// numbers are a usable embedding on their own, at a small quality cost and a
// third of the disk and scan time. The store keeps dims per vector, so a
// different size later only needs a re-index.
const Dims = 256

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
