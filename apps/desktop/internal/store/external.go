package store

import (
	"context"
	"fmt"
	"sync"
	"time"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// externalPoll is how often the app looks for events another process wrote
// to local.db (the headless `cravfted mcp` while the app's own MCP server is
// off or its port is taken). The read is one indexed range query, so once a
// second costs next to nothing. A var, not a const, so tests can shorten it.
var externalPoll = time.Second

// ownEventTTL is how long an event this process wrote stays in the "mine"
// set. The next poll normally removes it; the TTL only cleans up
// events compaction folded away before the poll saw them.
const ownEventTTL = time.Minute

// externalWatch finds events in the outbox that this process didn't write and
// replays them as changes, so the window and the embeddings indexer see rows
// written by another process exactly like the app's own edits.
//
// Why this is needed: the engine tells subscribers about writes made through
// its own Write calls, in this process. SQLite has no cross-process change
// notifications, so a row the headless MCP process saves lands in the file
// but nothing here hears about it until the page reloads.
type externalWatch struct {
	// mu guards own. It is taken briefly from two goroutines: the engine's
	// change callback (markOwn) and the poll loop (takeOwn / sweep). Neither
	// does any I/O or calls out while holding it, so it can't deadlock.
	mu  sync.Mutex
	own map[string]time.Time // event id → when this process wrote it
}

func newExternalWatch() *externalWatch {
	return &externalWatch{own: map[string]time.Time{}}
}

// markOwn records an event this process wrote, so the poll skips it.
func (w *externalWatch) markOwn(eventID string) {
	w.mu.Lock()
	w.own[eventID] = time.Now()
	w.mu.Unlock()
}

// takeOwn reports whether this process wrote the event, and forgets it.
func (w *externalWatch) takeOwn(eventID string) bool {
	w.mu.Lock()
	defer w.mu.Unlock()
	// The "comma ok" lookup: ok says whether the key was present at all.
	_, ok := w.own[eventID]
	delete(w.own, eventID)
	return ok
}

// sweep drops entries older than ownEventTTL.
func (w *externalWatch) sweep(now time.Time) {
	w.mu.Lock()
	defer w.mu.Unlock()
	for id, at := range w.own {
		if now.Sub(at) > ownEventTTL {
			delete(w.own, id) // deleting during range is allowed in Go
		}
	}
}

// outboxEvent is one row of the engine's outbox, as much as a Change needs.
type outboxEvent struct {
	id, collection, kind, key string
	seq                       int64
}

// newerEvents reads outbox events after seq, oldest first. The outbox table
// and its local_seq column belong to the engine (es.Schema); local_seq is
// UNIQUE, so the range read uses its index.
func newerEvents(ctx context.Context, db *opened, seq int64) ([]outboxEvent, error) {
	table := es.Schema{Prefix: es.DefaultSchemaPrefix}.Outbox()
	rows, err := db.pool.QueryContext(ctx, fmt.Sprintf(
		`SELECT event_id, collection_id, type, key, local_seq FROM %s
		 WHERE local_seq > ? ORDER BY local_seq LIMIT 500`, table), seq)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var events []outboxEvent
	for rows.Next() {
		var e outboxEvent
		if err := rows.Scan(&e.id, &e.collection, &e.kind, &e.key, &e.seq); err != nil {
			return nil, err
		}
		events = append(events, e)
	}
	return events, rows.Err()
}

// lastSeq is the newest outbox sequence number, or 0 when the outbox is empty.
func lastSeq(ctx context.Context, db *opened) (int64, error) {
	table := es.Schema{Prefix: es.DefaultSchemaPrefix}.Outbox()
	var seq int64
	err := db.pool.QueryRowContext(ctx, fmt.Sprintf(
		`SELECT COALESCE(MAX(local_seq), 0) FROM %s`, table)).Scan(&seq)
	return seq, err
}

// startExternalWatch runs the poll loop in a goroutine and returns the func
// that stops it.
//
// Lifecycle: Open starts it (app only, see the caller); the returned stop is
// part of s.unsub, which ServiceShutdown calls. stop cancels the context, the
// loop returns, and s.background.Done runs. ServiceShutdown then waits on
// s.background before closing the database, so the loop never queries a
// closed pool.
func (s *Service) startExternalWatch(db *opened, watch *externalWatch) func() {
	ctx, cancel := context.WithCancel(context.Background())
	seq, err := lastSeq(ctx, db)
	if err != nil {
		s.logWarn("store: external watch not started", err)
		cancel()
		return func() {}
	}
	// WaitGroup.Go (Go 1.25+) does Add(1) before starting the goroutine and
	// Done() when it returns, so Wait can't start before the count goes up.
	s.background.Go(func() {
		ticker := time.NewTicker(externalPoll)
		defer ticker.Stop()
		for {
			// select waits on several channels at once: whichever is ready
			// first wins. ctx.Done() closes when stop is called.
			select {
			case <-ctx.Done():
				return
			case now := <-ticker.C:
				seq = s.replayExternal(ctx, db, watch, seq)
				watch.sweep(now)
			}
		}
	})
	return cancel
}

// replayExternal emits a Change for every event after seq that this process
// didn't write, then fresh sync status (so "waiting to sync" counts them).
// It returns the new high-water mark.
func (s *Service) replayExternal(ctx context.Context, db *opened, watch *externalWatch, seq int64) int64 {
	events, err := newerEvents(ctx, db, seq)
	if err != nil {
		if ctx.Err() == nil {
			s.logWarn("store: external watch read failed", err)
		}
		return seq
	}
	external := 0
	for _, e := range events {
		seq = e.seq
		if watch.takeOwn(e.id) {
			continue
		}
		external++
		change := es.Change{Collection: e.collection, Type: e.kind, Key: e.key, Origin: "local", EventID: e.id}
		if s.emit != nil {
			s.emit(change)
		}
		if s.onChange != nil {
			s.onChange(change)
		}
	}
	if external > 0 && s.emitState != nil {
		if status, err := db.engine.SyncStatus(ctx); err == nil {
			s.emitState(status)
		}
	}
	return seq
}

func (s *Service) logWarn(msg string, err error) {
	if s.log != nil {
		s.log.Warn(msg, "error", err)
	}
}
