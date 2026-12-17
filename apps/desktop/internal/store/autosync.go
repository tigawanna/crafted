package store

import (
	"context"
	"time"

	"github.com/tigawanna/crafted/apps/desktop/internal/telemetry"
	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// syncSlot is how often background sync runs, on fixed UTC wall-clock slots
// (:00, :15, :30, :45) rather than "every N minutes since launch". Nest runs on
// a scale-to-zero platform billed while awake; when every device syncs in the
// same window, one wake-up serves them all. The same slots also pick up
// remote edits when this device writes nothing.
const syncSlot = 15 * time.Minute

// syncJitter spreads each device's slot run over a random 0-30 s, so a burst
// of devices doesn't land on the server in the same millisecond.
const syncJitter = 30 * time.Second

// SetSyncGate gives the store a check for "may this device talk to the
// server" (signed in). A package function, not a method, so Wails does not
// bind it. Without a gate the store never syncs in the background.
func SetSyncGate(s *Service, canSync func() bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.canSync = canSync
}

// gateOpen copies the gate under the lock, then calls it after unlocking.
// Calling unknown code while holding a lock invites deadlocks: if that code
// ever calls back into the service it would wait on the lock forever.
func (s *Service) gateOpen() bool {
	s.mu.Lock()
	canSync, switching := s.canSync, s.switching
	s.mu.Unlock()
	if switching {
		return false
	}
	// A custom server with its own token needs no Cravfted sign-in; one the
	// user lets us forward the sign-in to does, like the official server.
	if s.target != nil {
		if custom, forward := s.target.mode(); custom && !forward {
			return true
		}
	}
	return canSync != nil && canSync() // && short-circuits: no call when nil
}

// startAutoSync runs Sync once at start, on every slot, and on SyncNow, but
// only while the gate is open and the server's sync preflight allows it
// (mayRun, in access.go). Local edits wait for the next slot; "Sync now"
// and the sync after signing in stay immediate. The engine's own SyncEnabled flag
// (the user's managed-sync preference) still decides whether a run pushes and
// pulls.
//
// The engine runs this loop in its own goroutine (a lightweight thread), so
// IsOnline and OnError below are called from that goroutine, not this one.
func (s *Service) startAutoSync(db *opened) {
	if s.transport == nil {
		return
	}
	auto, err := db.engine.StartAutoSync(context.Background(), es.AutoSyncOptions{
		Align:       syncSlot,
		AlignJitter: syncJitter,
		IsOnline:    s.mayRun, // a method value: passes the method itself, not its result
		OnError: func(result es.SyncResult) {
			if s.log != nil {
				s.log.Warn("store: background sync failed", "errors", len(result.Errors))
			}
		},
	})
	if err != nil {
		if s.log != nil {
			s.log.Warn("store: auto-sync not started", "error", err)
		}
		return
	}
	db.auto = auto
}

// onSyncComplete trims history after every clean sync, foreground or background.
func (s *Service) onSyncComplete(_ context.Context, _ es.SyncTrigger, result es.SyncResult) {
	if len(result.Errors) > 0 || result.BatchHold != nil {
		return
	}
	// Off the sync path: maintenance takes its own write transaction, so it
	// runs in a new goroutine and this hook returns at once.
	//
	// s.background is a sync.WaitGroup: a counter of running goroutines.
	// background.Go(f) adds 1 and starts f; the counter drops by 1 when f
	// returns. ServiceShutdown calls background.Wait(), which blocks until the
	// counter is 0, so the database is never closed under a running maintain.
	//
	// The Go call happens under s.mu, after checking s.db. Shutdown sets s.db
	// to nil under the same lock *before* it calls Wait, so a goroutine is
	// either counted before Wait starts or never started at all. Without the
	// lock, a maintain could slip in after Wait already returned.
	s.mu.Lock()
	defer s.mu.Unlock()
	db := s.db
	if db == nil {
		return // shut down while the sync was running: nothing to trim
	}
	s.background.Go(func() { s.maintain(context.Background(), db) })
}

// SyncNow runs a sync immediately (for "Sync now" and after signing in).
// It goes through the auto-sync loop when it can, so it merges with a run
// already queued instead of racing it.
func (s *Service) SyncNow() (SyncSummary, error) {
	defer telemetry.Begin("sync: now")()
	db, err := s.current()
	if err != nil {
		return SyncSummary{}, err
	}
	if db.auto == nil || !s.gateOpen() {
		return s.Sync(false)
	}
	// Ask the server first (not the cached answer: the user may have just
	// upgraded). A refusal is a summary error, not a Go error, so the UI
	// shows the reason the way it shows any failed sync.
	if reason := s.refusal(); reason != "" {
		return SyncSummary{Errors: []string{reason}}, nil
	}
	result, err := db.auto.SyncNow(context.Background())
	return summarize(result), err
}

// summarize turns the engine's result into the JSON-friendly SyncSummary.
func summarize(result es.SyncResult) SyncSummary {
	summary := SyncSummary{Pushed: result.Pushed, Pulled: result.Pulled, Deferred: result.BatchHold != nil}
	for _, failure := range result.Errors {
		// append on a nil slice is fine: it allocates on first use.
		summary.Errors = append(summary.Errors, failure.Error())
	}
	return summary
}
