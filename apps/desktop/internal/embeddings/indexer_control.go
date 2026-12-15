package embeddings

import (
	"context"
	"time"
)

// ReasonResume names the catch-up pass that runs when a pause ends.
const ReasonResume = "resume"

// MaxPause bounds Pause: background indexing should never be off for good
// by accident. Longer than a working session, shorter than a forgotten day.
const MaxPause = 8 * time.Hour

// Cancel stops the pass in flight, if any. The rows it did not reach keep
// their old vectors (or none) until the next pass that covers them: the
// next edit for its collection, the next start, or a re-index.
func (ix *Indexer) Cancel() {
	// Copy the cancel func under mu, call it outside: calling a CancelFunc
	// never blocks, but keeping the critical section to a copy is the habit
	// that keeps mu deadlock-free.
	ix.mu.Lock()
	cancel := ix.passCancel
	ix.mu.Unlock()
	if cancel != nil {
		cancel()
	}
}

// Pause stops the pass in flight and holds every later one until d has
// passed (capped at MaxPause). Edits made meanwhile are not lost: the loop
// runs one catch-up pass over everything when the pause ends.
func (ix *Indexer) Pause(d time.Duration) {
	if d <= 0 {
		ix.Resume()
		return
	}
	d = min(d, MaxPause) // min is a Go 1.21 builtin for ordered types
	until := time.Now().Add(d).UnixMilli()
	ix.setStatus(func(s *IndexStatus) { s.PausedUntil = until })
	ix.Cancel()
	ix.poke()
}

// Resume ends a pause now; the catch-up pass starts at once.
func (ix *Indexer) Resume() {
	ix.setStatus(func(s *IndexStatus) { s.PausedUntil = 0 })
	ix.poke()
}

// poke tells the loop the pause changed, so it can re-arm its resume timer.
// Capacity 1 and a non-blocking send, as with reindex: one pending poke
// carries the news of any number of changes.
func (ix *Indexer) poke() {
	select {
	case ix.control <- struct{}{}:
	default:
	}
}

// pausedFor is how long the pause has left (0: not paused).
func (ix *Indexer) pausedFor() time.Duration {
	until := ix.Status().PausedUntil
	if until == 0 {
		return 0
	}
	return max(0, time.Until(time.UnixMilli(until)))
}

// passContext derives the context one pass runs under and remembers its
// cancel func, so Cancel and Pause can stop just this pass without stopping
// the loop. The returned func must be called when the pass ends (defer).
func (ix *Indexer) passContext(parent context.Context) (context.Context, func()) {
	ctx, cancel := context.WithCancel(parent)
	ix.mu.Lock()
	ix.passCancel = cancel
	ix.mu.Unlock()
	return ctx, func() {
		ix.mu.Lock()
		ix.passCancel = nil
		ix.mu.Unlock()
		cancel() // releases the context; harmless if already cancelled
	}
}
