package embeddings

import (
	"context"
	"strings"
)

// Chunking, shared with Tangerine (apps/wails-desktop/internal/embeddings/
// chunk.go, same splitText) and measured in local-rag-evals (SPEC.md).
// EmbeddingGemma reads at most 512 tokens here; anything past that used to
// be silently cut off, so the end of a long job description or cover letter
// could never be found. Now a long row becomes several overlapping chunks,
// each embedded on its own, and search ranks the row by its closest chunk
// (store.Similar).

// chunker is implemented by a model that knows its tokenizer and window.
// The indexer and the manager check for it with a type assertion
// (`x.(chunker)`), so a model without it, such as a plain .tflite runtime
// or a test fake, keeps working: its row is embedded whole, as before.
type chunker interface {
	ChunkDocument(ctx context.Context, prefix, body string) []string
}

// ChunkDocument splits body so that prefix+chunk fits the encoder window,
// and returns each chunk with prefix in front. prefix is the document
// format's "title: X | text: ", so every chunk carries the row's title and
// reads as a document of its own. Neighbouring chunks share about an eighth
// of a window, so a sentence on a boundary is findable from both sides. If
// the model cannot prepare (not downloaded yet), the text goes back whole:
// Embed then reports the real error.
func (m *EmbeddingGemmaModel) ChunkDocument(ctx context.Context, prefix, body string) []string {
	// mu guards the tokenizer and the prepared state; held for the whole
	// split because counting tokens reads the tokenizer. Nothing in here
	// waits on another lock or goroutine, so it can't deadlock with Embed,
	// which takes the same mu afterwards.
	m.mu.Lock()
	defer m.mu.Unlock()
	if body == "" || m.prepareLocked(ctx) != nil {
		return []string{prefix + body}
	}
	count := func(s string) int { return len(m.tokenizer.EncodeDocument(s)) }
	// EncodeDocument adds BOS and EOS to both counts, so the budget is a
	// couple of tokens under the window: a little room, never an overflow.
	budget := m.encoderSequence - count(prefix)
	pieces := splitText(body, budget, m.encoderSequence/8, count)
	chunks := make([]string, len(pieces))
	for index, piece := range pieces {
		chunks[index] = prefix + piece
	}
	return chunks
}

// splitText cuts text into chunks of at most maxTokens tokens, with about
// overlapTokens of shared text between neighbours. count reports a string's
// token count (the model's tokenizer in production, a word count in tests).
// Cuts prefer a line break, then a space, near the budget; binary search
// keeps the repeated token counting logarithmic instead of quadratic.
func splitText(text string, maxTokens, overlapTokens int, count func(string) int) []string {
	if text == "" {
		return nil
	}
	if maxTokens <= 0 {
		return []string{text}
	}
	var chunks []string
	remaining := text
	for remaining != "" {
		if count(remaining) <= maxTokens {
			chunks = append(chunks, remaining)
			break
		}
		// Longest prefix that fits: count grows with the prefix, so search.
		lo, hi := 1, len(remaining)-1
		for lo < hi {
			mid := lo + (hi-lo+1)/2
			if count(remaining[:mid]) <= maxTokens {
				lo = mid
			} else {
				hi = mid - 1
			}
		}
		cut := lo
		// Snap to a boundary in the second half so chunks rarely end mid-word.
		if idx := strings.LastIndexByte(remaining[:cut], '\n'); idx >= cut/2 {
			cut = idx + 1
		} else if idx := strings.LastIndexAny(remaining[:cut], " \t"); idx >= cut/2 {
			cut = idx + 1
		}
		chunks = append(chunks, remaining[:cut])

		// Advance to the smallest start whose tail fits the overlap budget.
		lo, hi = 0, cut
		for lo < hi {
			mid := (lo + hi) / 2
			if count(remaining[mid:cut]) <= overlapTokens {
				hi = mid
			} else {
				lo = mid + 1
			}
		}
		advance := lo
		if advance == 0 {
			// Even one byte exceeds the overlap: drop it rather than loop.
			advance = cut
		}
		remaining = remaining[advance:]
	}
	return chunks
}
