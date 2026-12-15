package embeddings

import (
	"slices"
	"time"
)

// Why an index pass ran. They name the pass in the Activity tab and the
// status bar ("Indexing your edits").
const (
	ReasonStartup  = "startup"  // catch-up when the app opens
	ReasonEdits    = "edits"    // rows changed (debounced)
	ReasonManual   = "manual"   // the Re-index button, a model switch or download
	ReasonSchedule = "schedule" // the 14-day full re-index
)

// IndexRun is one finished pass, for Settings → Embeddings → Activity.
type IndexRun struct {
	Reason string `json:"reason"`
	// StartedAt and FinishedAt are Unix milliseconds.
	StartedAt  int64 `json:"startedAt"`
	FinishedAt int64 `json:"finishedAt"`
	// Embedded rows out of Total planned; fewer means it stopped early.
	Embedded int    `json:"embedded"`
	Total    int    `json:"total"`
	Error    string `json:"error,omitempty"`
	// Cancelled is true when the user stopped it (Cancel or Pause).
	Cancelled bool `json:"cancelled,omitempty"`
}

// maxIndexRuns bounds the history kept in memory. It is not persisted: it
// answers "what has the indexer been doing lately", not an audit log.
const maxIndexRuns = 30

// recordRun appends a finished pass, newest first. Passes that found nothing
// to embed and did not fail are left out, or every launch would add one.
// The caller must not hold ix.mu; recordRun takes it briefly.
func (ix *Indexer) recordRun(run IndexRun) {
	if run.Total == 0 && run.Error == "" && !run.Cancelled {
		return
	}
	ix.mu.Lock()
	defer ix.mu.Unlock()
	ix.history = slices.Insert(ix.history, 0, run)
	if len(ix.history) > maxIndexRuns {
		ix.history = ix.history[:maxIndexRuns]
	}
}

// History returns the recent passes, newest first. slices.Clone copies the
// slice, so the caller can't see later inserts or race the indexer goroutine.
func (ix *Indexer) History() []IndexRun {
	ix.mu.Lock()
	defer ix.mu.Unlock()
	return slices.Clone(ix.history)
}

// nowMillis is time.Now as Unix milliseconds, the unit the frontend uses.
func nowMillis() int64 { return time.Now().UnixMilli() }
