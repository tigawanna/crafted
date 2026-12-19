package embeddings

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"log/slog"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"github.com/tigawanna/crafted/apps/desktop/internal/store"
	"github.com/tigawanna/crafted/apps/desktop/internal/telemetry"
	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// IndexEvent carries IndexStatus to the settings page while a pass runs.
const IndexEvent = "embeddings:index"

// ReindexEvery is how often everything is re-embedded (owner decision,
// 04-03). The same model on the same text gives the same vector, so this
// mostly repairs; changes are picked up as they happen.
const ReindexEvery = 14 * 24 * time.Hour

const (
	// changeDebounce batches a burst of writes (a sync pull, an import)
	// into one pass instead of one per row.
	changeDebounce = 2 * time.Second
	// openPoll is how often the loop checks whether the library is open
	// yet: the frontend opens it after the window loads.
	openPoll = 2 * time.Second
	// scheduleCheck is how often the loop asks "is a re-index due?".
	scheduleCheck = time.Hour
)

// IndexStatus is what the settings page shows about the index.
type IndexStatus struct {
	Running bool   `json:"running"`
	Done    int    `json:"done"`
	Total   int    `json:"total"`
	Error   string `json:"error,omitempty"`
	// Reason and StartedAt describe the pass in progress (see ReasonEdits).
	Reason    string `json:"reason,omitempty"`
	StartedAt int64  `json:"startedAt,omitempty"`
	// LastFullRun is when every row was last re-embedded (Unix ms, 0: never).
	LastFullRun int64 `json:"lastFullRun"`
	// PausedUntil is when a pause ends (Unix ms, 0: not paused).
	PausedUntil int64 `json:"pausedUntil,omitempty"`
	// Disabled: the user turned background embedding off in Settings.
	Disabled bool `json:"disabled,omitempty"`
	// Throttled: the machine is under heavy load, so the pass in progress is
	// resting longer between embeds on its own (throttle.go).
	Throttled bool `json:"throttled,omitempty"`
}

// Embedder is what the indexer needs from a model: the space's name and the
// two embed calls. *EmbeddingModelManager has these methods, so it satisfies
// the interface implicitly; tests pass a fake.
type Embedder interface {
	Model() string
	Embed(ctx context.Context, text string) ([]float32, error)
	EmbedQuery(ctx context.Context, text string) ([]float32, error)
}

// IndexerOptions configures an Indexer.
type IndexerOptions struct {
	Store  *store.Service
	Models Embedder
	// SchedulePath persists LastFullRun (JSON). Empty does not persist.
	SchedulePath string
	// PrefsPath persists the user's EmbeddingSettings (JSON, see
	// settings.go). Empty does not persist.
	PrefsPath string
	Log       *slog.Logger
	// OnStatus receives every status change, from the indexer's goroutine.
	OnStatus func(IndexStatus)
	// MaxDistance overrides the shared search cut-off (dims.go); 0 keeps
	// it. Tests with a fake embedder set it above 2 to turn the cut off.
	MaxDistance float64
}

// Indexer keeps store_embedding_chunks in step with the rows. One goroutine (run)
// does all the work; everything else only sends it messages over channels,
// so the index itself is never touched by two goroutines at once.
type Indexer struct {
	opts IndexerOptions

	// changes carries the collection of every committed write. Buffered, so
	// the store's callback almost never waits; when the buffer is full the
	// send is dropped (see noteChange), which is safe because the next
	// catch-up pass hashes every row anyway.
	changes chan string
	// reindex asks for a full pass. Capacity 1: a second click while one is
	// queued changes nothing, so it is dropped too.
	reindex chan struct{}
	// control wakes the loop when a pause starts or ends (see poke).
	control chan struct{}

	// cancel stops run; wg lets Stop wait until run has returned. Both are
	// set in Start, before the goroutine exists, and only read after.
	cancel context.CancelFunc
	wg     sync.WaitGroup

	// mu guards status, history and passCancel. Held only to copy or update
	// them, never across an embed or a store call, so Status() answers at
	// once mid-pass.
	mu      sync.Mutex
	status  IndexStatus
	history []IndexRun
	// passCancel stops the pass in flight (nil between passes); see
	// passContext in indexer_control.go.
	passCancel context.CancelFunc

	// settings holds the user's EmbeddingSettings. atomic.Pointer swaps the
	// whole struct in one step, so goroutines can read and write it at the
	// same time without a mutex: the Settings page stores a new value while
	// the indexer goroutine loads the current one before each rest, and
	// neither ever waits. Readers never modify the struct they get.
	settings atomic.Pointer[EmbeddingSettings]
}

// NewIndexer builds an indexer. Nothing runs until Start.
func NewIndexer(opts IndexerOptions) *Indexer {
	ix := &Indexer{
		opts:    opts,
		changes: make(chan string, 256),
		reindex: make(chan struct{}, 1),
		control: make(chan struct{}, 1),
		status:  IndexStatus{LastFullRun: loadLastFullRun(opts.SchedulePath)},
	}
	settings := LoadEmbeddingSettings(opts.PrefsPath)
	ix.settings.Store(&settings)
	ix.status.Disabled = !settings.Enabled
	return ix
}

// Start launches the indexer goroutine and hooks it to the store's changes.
// Call it once; Stop ends it.
func (ix *Indexer) Start() {
	ctx, cancel := context.WithCancel(context.Background())
	ix.cancel = cancel
	store.OnChange(ix.opts.Store, ix.noteChange) // a method value as callback
	// Add before `go`: if the goroutine were started first, a Stop racing
	// with it could reach wg.Wait while the count is still 0 and return
	// before run has even begun.
	ix.wg.Add(1)
	go func() {
		defer ix.wg.Done() // runs however run returns, even on panic
		ix.run(ctx)
	}()
}

// Stop cancels the goroutine and waits for it. An embed in flight sees the
// cancelled context and returns, so this takes at most one batch.
func (ix *Indexer) Stop() {
	if ix.cancel == nil {
		return // never started
	}
	ix.cancel()
	ix.wg.Wait()
}

// Reindex asks for a full pass now (the settings page's button).
func (ix *Indexer) Reindex() {
	// select with a default never blocks: if the buffer already holds a
	// request, this one is dropped.
	select {
	case ix.reindex <- struct{}{}:
	default:
	}
}

// Status returns a copy of the current status.
func (ix *Indexer) Status() IndexStatus {
	ix.mu.Lock()
	defer ix.mu.Unlock()
	return ix.status // a struct is copied on return, so callers can't race us
}

// noteChange runs on the store engine's goroutine after each write. It must
// not block the engine, hence the non-blocking send.
func (ix *Indexer) noteChange(change es.Change) {
	if _, ok := searchableByID(change.Collection); !ok {
		return
	}
	select {
	case ix.changes <- change.Collection:
	default:
	}
}

// run is the indexer's only goroutine. It waits for the library to open,
// catches up once, then reacts to changes, the button and the schedule
// until ctx is cancelled.
func (ix *Indexer) run(ctx context.Context) {
	if !ix.waitForOpen(ctx) {
		return
	}
	// While paused (or turned off in Settings), work is only remembered:
	// owedForce notes a re-index to run when it ends, so nothing is lost and
	// nothing runs twice.
	paused := false
	owedForce := false
	switch {
	case !ix.Enabled():
		// Off at launch: the catch-up pass when it is turned on covers
		// everything, so the start-up pass is simply skipped.
		paused = true
		owedForce = ix.due()
	case ix.due():
		ix.pass(ctx, collectionIDs(), true, ReasonSchedule)
	default:
		ix.pass(ctx, collectionIDs(), false, ReasonStartup)
	}

	pending := map[string]bool{} // collections changed since the last pass
	// Stopped timers whose channels are drained: they only fire after Reset.
	debounce := time.NewTimer(time.Hour)
	debounce.Stop()
	resume := time.NewTimer(time.Hour)
	resume.Stop()
	schedule := time.NewTicker(scheduleCheck)
	defer schedule.Stop()
	for {
		// select waits on several channels and runs the case of whichever
		// is ready first. ctx.Done() closes when Stop cancels the context.
		select {
		case <-ctx.Done():
			debounce.Stop()
			resume.Stop()
			return
		case collection := <-ix.changes:
			pending[collection] = true
			if !paused {
				debounce.Reset(changeDebounce)
			}
		case <-debounce.C:
			ids := make([]string, 0, len(pending))
			for id := range pending {
				ids = append(ids, id)
			}
			pending = map[string]bool{}
			ix.pass(ctx, ids, false, ReasonEdits)
		case <-ix.reindex:
			if paused {
				owedForce = true
				continue
			}
			ix.pass(ctx, collectionIDs(), true, ReasonManual)
		case <-schedule.C:
			if !paused && ix.due() {
				ix.pass(ctx, collectionIDs(), true, ReasonSchedule)
			}
		case <-ix.control:
			left := ix.pausedFor()
			if left > 0 || !ix.Enabled() {
				paused = true
				debounce.Stop()
				if left > 0 {
					resume.Reset(left)
				} else {
					resume.Stop() // turned off: no timer ends that
				}
				continue
			}
			resume.Stop()
			if paused {
				paused = false
				owedForce = ix.catchUp(ctx, owedForce)
				pending = map[string]bool{}
			}
		case <-resume.C:
			ix.setStatus(func(s *IndexStatus) { s.PausedUntil = 0 })
			if !ix.Enabled() {
				continue // the pause ran out, but embedding is still off
			}
			paused = false
			owedForce = ix.catchUp(ctx, owedForce)
			pending = map[string]bool{}
		}
	}
}

// catchUp runs after a pause: one pass over every collection, forced when a
// re-index was asked for meanwhile. A pass skips rows whose hash and model
// match, so an unforced pass over everything is cheap and misses nothing.
// It returns the new "re-index owed" flag, which is always false.
func (ix *Indexer) catchUp(ctx context.Context, force bool) bool {
	if force {
		ix.pass(ctx, collectionIDs(), true, ReasonManual)
		return false
	}
	ix.pass(ctx, collectionIDs(), false, ReasonResume)
	return false
}

// waitForOpen polls until the frontend has opened the library. It returns
// false if ctx ends first.
func (ix *Indexer) waitForOpen(ctx context.Context) bool {
	ticker := time.NewTicker(openPoll)
	defer ticker.Stop()
	for !store.IsOpen(ix.opts.Store) {
		select {
		case <-ctx.Done():
			return false
		case <-ticker.C:
		}
	}
	return true
}

// due reports whether the 14-day re-index is owed.
func (ix *Indexer) due() bool {
	last := ix.Status().LastFullRun
	return last == 0 || time.Since(time.UnixMilli(last)) >= ReindexEvery
}

// pass embeds what changed in these collections; force re-embeds every row.
// Without a downloaded model it does nothing: ErrNotReady is not a failure.
func (ix *Indexer) pass(ctx context.Context, ids []string, force bool, reason string) {
	model := ix.modelKey()
	if model == "" || len(ids) == 0 {
		return
	}
	if ix.pausedFor() > 0 || !ix.Enabled() {
		return
	}
	// Performance → spikes name this pass if it pushes CPU up. defer runs
	// the end func however pass returns.
	defer telemetry.Begin("embeddings: index (" + reason + ")")()
	started := nowMillis()
	ix.setStatus(func(s *IndexStatus) {
		*s = IndexStatus{Running: true, Reason: reason, StartedAt: started, LastFullRun: s.LastFullRun, PausedUntil: s.PausedUntil, Disabled: s.Disabled}
	})
	passCtx, done := ix.passContext(ctx)
	err := ix.embedCollections(passCtx, ids, model, force, reason != ReasonManual)
	// Read the context's state before done(): done cancels it, after which
	// Err() is always non-nil.
	stopped := passCtx.Err()
	done()
	cancelled := false
	if stopped != nil {
		// Stopped: app exit, Cancel or Pause. LiteRT reports an interrupted
		// run as a runtime failure, not as the context's error, so report
		// the cause instead.
		err = stopped
		cancelled = ctx.Err() == nil // the loop still runs: the user stopped it
	}
	finished := time.Now().UnixMilli()
	ix.setStatus(func(s *IndexStatus) {
		s.Running = false
		s.Throttled = false
		s.Error = ""
		if err != nil && !errors.Is(err, ErrNotReady) && !errors.Is(err, context.Canceled) {
			s.Error = err.Error()
		}
		// A forced pass over everything that finished is the 14-day run.
		if force && err == nil && len(ids) == len(searchables) {
			s.LastFullRun = finished
		}
	})
	if force && err == nil && len(ids) == len(searchables) {
		saveLastFullRun(ix.opts.SchedulePath, finished)
	}
	final := ix.Status()
	ix.recordRun(IndexRun{
		Reason: reason, StartedAt: started, FinishedAt: finished,
		Embedded: final.Done, Total: final.Total, Error: final.Error,
		Cancelled: cancelled,
	})
	if err != nil && ix.opts.Log != nil && !errors.Is(err, context.Canceled) && !errors.Is(err, ErrNotReady) {
		ix.opts.Log.Warn("embeddings: index pass stopped", "error", err)
	}
}

// work is one row to embed: its document prefix and body (see document in
// collections.go), chunked just before embedding.
type work struct {
	collection, key, prefix, body, hash string
}

// embedCollections plans the pass (cheap: hashes only), then embeds. With
// pace set and the cool-down switch on (settings.go), it rests after each
// embed (see rest in pacing.go), so background passes don't hold a core at
// 100 % for minutes. Any pass also rests when the machine is under heavy
// load (throttle.go).
func (ix *Indexer) embedCollections(ctx context.Context, ids []string, model string, force, pace bool) error {
	var todo []work
	for _, id := range ids {
		if !store.Searchable(ix.opts.Store, id) {
			continue
		}
		planned, err := ix.plan(ctx, id, model, force)
		if err != nil {
			return err
		}
		todo = append(todo, planned...) // `planned...` spreads a slice into append
	}
	ix.setStatus(func(s *IndexStatus) { s.Total = len(todo) })
	for index, item := range todo {
		if err := ctx.Err(); err != nil {
			return err
		}
		chunks := ix.chunks(ctx, item)
		vectors := make([][]float32, 0, len(chunks))
		for _, chunk := range chunks {
			// Pace per chunk, not per row: a long row is several embeds,
			// and resting only after the last would hold a core for all.
			started := time.Now()
			vector, err := ix.opts.Models.Embed(ctx, chunk)
			if err != nil {
				return err
			}
			vectors = append(vectors, vector)
			busy := time.Since(started)
			share, throttled := paceShare(pace && ix.Settings().CoolDown, readMachineSignal())
			if throttled != ix.Status().Throttled {
				ix.setStatus(func(s *IndexStatus) { s.Throttled = throttled })
			}
			if err := rest(ctx, busy, share); err != nil {
				return err
			}
		}
		// All of a row's chunks are saved together, so a pass stopped
		// half-way through a row leaves the old vectors, never half of new.
		state := store.EmbeddingState{Model: model, ContentHash: item.hash}
		if err := store.SaveEmbedding(ctx, ix.opts.Store, item.collection, item.key, state, vectors); err != nil {
			return err
		}
		ix.setStatus(func(s *IndexStatus) { s.Done = index + 1 })
	}
	return nil
}

// chunks splits one row for embedding. ix.opts.Models.(chunker) is a type
// assertion with the "comma ok" form: ok is false, not a panic, when the
// model can't chunk, and then the row is embedded whole.
func (ix *Indexer) chunks(ctx context.Context, item work) []string {
	if model, ok := ix.opts.Models.(chunker); ok {
		return model.ChunkDocument(ctx, item.prefix, item.body)
	}
	return []string{item.prefix + item.body}
}

// plan lists one collection's rows that need a vector, and forgets the
// vectors of rows that are gone or now have no text.
func (ix *Indexer) plan(ctx context.Context, id, model string, force bool) ([]work, error) {
	config, _ := searchableByID(id) // ids come from searchables, so it's found
	rows, err := ix.opts.Store.List(id)
	if err != nil {
		return nil, err
	}
	states, err := store.EmbeddingStates(ctx, ix.opts.Store, id)
	if err != nil {
		return nil, err
	}
	var todo []work
	seen := make(map[string]bool, len(rows))
	for _, row := range rows {
		key := field2text(row["id"])
		prefix, body := config.document(row)
		if key == "" || prefix == "" {
			continue
		}
		seen[key] = true
		hash := contentHash(prefix + body)
		state, ok := states[key]
		if !force && ok && state.Model == model && state.ContentHash == hash {
			continue
		}
		todo = append(todo, work{collection: id, key: key, prefix: prefix, body: body, hash: hash})
	}
	for key := range states {
		if !seen[key] {
			if err := store.ForgetEmbedding(ctx, ix.opts.Store, id, key); err != nil {
				return nil, err
			}
		}
	}
	return todo, nil
}

// modelKey names the vector space: the model family, the cut and the
// document format, so a change of any of them re-embeds everything. "" while
// no model is chosen.
func (ix *Indexer) modelKey() string {
	model := ix.opts.Models.Model()
	if model == "" {
		return ""
	}
	return model + "@" + strconv.Itoa(Dims) + DocFormat
}

// setStatus applies change under mu, then reports the new status outside
// it: OnStatus emits a Wails event, and nothing slow runs while mu is held.
func (ix *Indexer) setStatus(change func(*IndexStatus)) {
	ix.mu.Lock()
	change(&ix.status)
	snapshot := ix.status
	ix.mu.Unlock()
	if ix.opts.OnStatus != nil {
		ix.opts.OnStatus(snapshot)
	}
}

// contentHash fingerprints a row's text, so an unchanged row is skipped.
func contentHash(text string) string {
	sum := sha256.Sum256([]byte(text)) // a [32]byte array, not a slice
	return hex.EncodeToString(sum[:])  // sum[:] makes a slice over it
}

// collectionIDs lists every searchable collection.
func collectionIDs() []string {
	ids := make([]string, len(searchables))
	for index, item := range searchables {
		ids[index] = item.ID
	}
	return ids
}
