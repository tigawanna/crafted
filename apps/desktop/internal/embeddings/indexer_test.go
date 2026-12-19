package embeddings

import (
	"context"
	"hash/fnv"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/tigawanna/crafted/apps/desktop/internal/store"
)

// fakeEmbedder turns text into a bag-of-words vector: each word adds 1 to
// one of Dims slots. Texts sharing words land close together, which is all
// these tests need from a model. calls counts Embed, to check skipping.
type fakeEmbedder struct {
	calls atomic.Int64 // atomic: Embed may run while the test reads it
}

func (f *fakeEmbedder) Model() string { return "fake" }

func (f *fakeEmbedder) Embed(_ context.Context, text string) ([]float32, error) {
	f.calls.Add(1)
	return bagOfWords(text), nil
}

func (f *fakeEmbedder) EmbedQuery(_ context.Context, text string) ([]float32, error) {
	return bagOfWords(text), nil
}

// noCutOff turns off the search cut-off: bag-of-words distances are not
// EmbeddingGemma's, so the shared threshold means nothing for them.
const noCutOff = 3

func bagOfWords(text string) []float32 {
	vector := make([]float32, Dims)
	for _, word := range strings.Fields(strings.ToLower(text)) {
		h := fnv.New32a()
		_, _ = h.Write([]byte(word))
		vector[h.Sum32()%Dims]++
	}
	return truncate(vector, Dims)
}

func openStore(t *testing.T) *store.Service {
	t.Helper()
	service := store.NewService(filepath.Join(t.TempDir(), "local.db"), nil, nil)
	if err := service.Open([]store.CollectionSpec{{ID: "job"}, {ID: "resumeProject"}, {ID: "resumeExperienceBullet"}}); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = service.ServiceShutdown() })
	return service
}

func apply(t *testing.T, s *store.Service, ops ...store.Op) {
	t.Helper()
	if err := s.Apply(ops); err != nil {
		t.Fatal(err)
	}
}

func TestIndexerEmbedsSkipsUnchangedAndForgetsDeleted(t *testing.T) {
	ctx := context.Background()
	s := openStore(t)
	apply(t, s,
		store.Op{Type: store.OpInsert, Collection: "job", Key: "j1", Row: map[string]any{
			"id": "j1", "company": "Acme", "title": "Go developer", "description": "offline sync engine", "status": "saved", "updatedAt": 1}},
		store.Op{Type: store.OpInsert, Collection: "resumeProject", Key: "p1", Row: map[string]any{
			"id": "p1", "name": "Garden planner", "description": "plants and watering"}},
	)
	model := &fakeEmbedder{}
	ix := NewIndexer(IndexerOptions{Store: s, Models: model, MaxDistance: noCutOff})

	ix.pass(ctx, collectionIDs(), false, ReasonEdits)
	if got := model.calls.Load(); got != 2 {
		t.Fatalf("first pass embedded %d rows, want 2", got)
	}
	// Nothing changed: a second pass only hashes.
	ix.pass(ctx, collectionIDs(), false, ReasonEdits)
	if got := model.calls.Load(); got != 2 {
		t.Fatalf("unchanged pass embedded %d more", got-2)
	}

	hits, err := ix.search(ctx, "offline sync", 5, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(hits) == 0 || hits[0].Key != "j1" || hits[0].Route != "/jobs/j1" || hits[0].Title != "Go developer" {
		t.Fatalf("hits = %+v", hits)
	}

	// An edit re-embeds that row only; a delete forgets its vector.
	apply(t, s, store.Op{Type: store.OpUpdate, Collection: "resumeProject", Key: "p1", Row: map[string]any{
		"id": "p1", "name": "Garden planner", "description": "offline sync for gardens"}})
	apply(t, s, store.Op{Type: store.OpDelete, Collection: "job", Key: "j1"})
	ix.pass(ctx, collectionIDs(), false, ReasonEdits)
	if got := model.calls.Load(); got != 3 {
		t.Fatalf("after edit embedded %d rows in total, want 3", got)
	}
	hits, err = ix.search(ctx, "offline sync", 5, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(hits) != 1 || hits[0].Key != "p1" || hits[0].Route != "/resume-projects?open=p1" {
		t.Fatalf("after edit + delete = %+v", hits)
	}
	counts, err := ix.counts(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, count := range counts {
		if count.Collection == "resumeProject" && (count.Embedded != 1 || count.Rows != 1) {
			t.Fatalf("resumeProject count = %+v", count)
		}
	}

	// A forced pass re-embeds everything and records the full run.
	ix.pass(ctx, collectionIDs(), true, ReasonManual)
	if got := model.calls.Load(); got != 4 {
		t.Fatalf("forced pass: %d embeds in total, want 4", got)
	}
	if ix.Status().LastFullRun == 0 || ix.due() {
		t.Fatalf("status after full run = %+v", ix.Status())
	}

	// Every pass that embedded something is in the history, newest first;
	// the second pass above found nothing to do, so it is not.
	history := ix.History()
	if len(history) == 0 || history[0].Reason != ReasonManual || history[0].Embedded != history[0].Total {
		t.Fatalf("history = %+v", history)
	}
	for _, run := range history {
		if run.Total == 0 && run.Error == "" {
			t.Fatalf("an empty pass was recorded: %+v", run)
		}
	}
}

func TestIndexerGoroutineFollowsChangesAndStops(t *testing.T) {
	s := openStore(t)
	model := &fakeEmbedder{}
	statuses := make(chan IndexStatus, 64)
	ix := NewIndexer(IndexerOptions{Store: s, Models: model, MaxDistance: noCutOff, OnStatus: func(status IndexStatus) {
		select {
		case statuses <- status:
		default:
		}
	}})
	ix.Start()
	// Stop must return even though the loop is waiting on its channels.
	defer ix.Stop()

	apply(t, s, store.Op{Type: store.OpInsert, Collection: "resumeExperienceBullet", Key: "b1", Row: map[string]any{
		"id": "b1", "experienceId": "e1", "text": "Shipped the offline sync engine"}})
	// Wait for a finished pass that embedded the bullet.
	for status := range statuses {
		if !status.Running && model.calls.Load() >= 1 {
			break
		}
	}
	hits, err := ix.search(context.Background(), "offline sync engine", 3, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(hits) != 1 || hits[0].Route != "/experiences/e1" {
		t.Fatalf("hits = %+v", hits)
	}
}

func TestTruncateKeepsUnitLength(t *testing.T) {
	vector := truncate([]float32{3, 4, 12, 99}, 2)
	if len(vector) != 2 || vector[0] != 0.6 || vector[1] != 0.8 {
		t.Fatalf("truncate = %v, want [0.6 0.8]", vector)
	}
}

func TestDocumentText(t *testing.T) {
	job, _ := searchableByID("job")
	got := job.text(map[string]any{"title": "Go developer", "company": "Acme", "description": "offline sync"})
	if want := "title: Go developer | text: Acme\noffline sync"; got != want {
		t.Fatalf("job text = %q, want %q", got, want)
	}
	// One field: no separate title.
	bullet, _ := searchableByID("resumeExperienceBullet")
	if got, want := bullet.text(map[string]any{"text": "Cut build time"}), "title: none | text: Cut build time"; got != want {
		t.Fatalf("bullet text = %q, want %q", got, want)
	}
	if got := bullet.text(map[string]any{}); got != "" {
		t.Fatalf("empty row text = %q, want empty", got)
	}
}

func TestSearchFiltersCollectionsAndCutOff(t *testing.T) {
	ctx := context.Background()
	s := openStore(t)
	apply(t, s,
		store.Op{Type: store.OpInsert, Collection: "job", Key: "j1", Row: map[string]any{
			"id": "j1", "company": "Acme", "title": "Go developer", "description": "offline sync engine", "status": "saved", "updatedAt": 1}},
		store.Op{Type: store.OpInsert, Collection: "resumeProject", Key: "p1", Row: map[string]any{
			"id": "p1", "name": "Sync tool", "description": "offline sync engine"}},
	)
	model := &fakeEmbedder{}
	ix := NewIndexer(IndexerOptions{Store: s, Models: model, MaxDistance: noCutOff})
	ix.pass(ctx, collectionIDs(), false, ReasonEdits)

	hits, err := ix.search(ctx, "offline sync", 5, []string{"resumeProject"})
	if err != nil {
		t.Fatal(err)
	}
	if len(hits) != 1 || hits[0].Collection != "resumeProject" {
		t.Fatalf("filtered hits = %+v, want only the project", hits)
	}

	// A tiny cut-off keeps nothing that isn't an exact match.
	strict := NewIndexer(IndexerOptions{Store: s, Models: model, MaxDistance: 1e-9})
	if hits, err = strict.search(ctx, "unrelated words entirely", 5, nil); err != nil {
		t.Fatal(err)
	}
	if len(hits) != 0 {
		t.Fatalf("cut-off kept %+v", hits)
	}
}
