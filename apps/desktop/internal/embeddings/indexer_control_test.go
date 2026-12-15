package embeddings

import (
	"context"
	"testing"
	"time"

	"github.com/tigawanna/crafted/apps/desktop/internal/store"
)

// blockingEmbedder embeds the first row, then waits until its context is
// cancelled, standing in for a long pass the user stops halfway.
type blockingEmbedder struct {
	fakeEmbedder
	started chan struct{}
}

func (b *blockingEmbedder) Embed(ctx context.Context, text string) ([]float32, error) {
	if b.calls.Add(1) == 2 {
		close(b.started)
		<-ctx.Done()
		return nil, ctx.Err()
	}
	return bagOfWords(text), nil
}

func twoJobs(t *testing.T) *store.Service {
	s := openStore(t)
	apply(t, s,
		store.Op{Type: store.OpInsert, Collection: "job", Key: "j1", Row: map[string]any{
			"id": "j1", "company": "Acme", "title": "Go developer", "description": "backend", "status": "saved", "updatedAt": 1}},
		store.Op{Type: store.OpInsert, Collection: "job", Key: "j2", Row: map[string]any{
			"id": "j2", "company": "Initech", "title": "Printer whisperer", "description": "offices", "status": "saved", "updatedAt": 1}},
	)
	return s
}

func TestCancelStopsThePassAndRecordsIt(t *testing.T) {
	model := &blockingEmbedder{started: make(chan struct{})}
	ix := NewIndexer(IndexerOptions{Store: twoJobs(t), Models: model})
	// The pass runs on its own goroutine here, as it does in run(); the test
	// cancels it from outside once it is blocked on the second row.
	finished := make(chan struct{})
	go func() {
		ix.pass(context.Background(), []string{"job"}, false, ReasonManual)
		close(finished)
	}()
	<-model.started
	ix.Cancel()
	<-finished

	status := ix.Status()
	if status.Running || status.Error != "" {
		t.Fatalf("status after cancel = %+v, want idle without an error", status)
	}
	history := ix.History()
	if len(history) != 1 || !history[0].Cancelled || history[0].Embedded != 1 {
		t.Fatalf("history = %+v, want one cancelled run with 1 embedded", history)
	}
}

func TestPauseHoldsPassesUntilResume(t *testing.T) {
	model := &fakeEmbedder{}
	ix := NewIndexer(IndexerOptions{Store: twoJobs(t), Models: model})
	ix.Pause(20 * time.Minute)
	if left := ix.pausedFor(); left < 19*time.Minute {
		t.Fatalf("pausedFor = %v, want about 20m", left)
	}
	ix.pass(context.Background(), []string{"job"}, false, ReasonEdits)
	if got := model.calls.Load(); got != 0 {
		t.Fatalf("a paused indexer embedded %d rows", got)
	}
	ix.Resume()
	ix.pass(context.Background(), []string{"job"}, false, ReasonResume)
	if got := model.calls.Load(); got != 2 {
		t.Fatalf("after resume embedded %d rows, want 2", got)
	}
}

func TestPauseIsCapped(t *testing.T) {
	ix := NewIndexer(IndexerOptions{})
	ix.Pause(72 * time.Hour)
	if left := ix.pausedFor(); left > MaxPause {
		t.Fatalf("pausedFor = %v, want at most %v", left, MaxPause)
	}
}
