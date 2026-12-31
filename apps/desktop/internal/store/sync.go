package store

import (
	"context"
	"time"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// Sync pushes then pulls. With no transport it returns an error.
// manual also replays inbox events left unresolved, even with sync disabled.
func (s *Service) Sync(manual bool) (SyncSummary, error) {
	s.mu.Lock()
	switching := s.switching
	s.mu.Unlock()
	if switching {
		return SyncSummary{}, errSwitching
	}
	db, err := s.current()
	if err != nil {
		return SyncSummary{}, err
	}
	ctx := context.Background()
	var result es.SyncResult // declared without a value: starts as the zero value
	if manual {
		var manualResult es.ManualSyncResult
		// `=` (not `:=`) assigns to the existing err instead of declaring a
		// new one inside this block, so the error reaches the return below.
		manualResult, err = db.engine.ManualSync(ctx)
		// ManualSyncResult embeds SyncResult (a field with no name), so the
		// embedded value is reached through its type name.
		result = manualResult.SyncResult
	} else {
		result, err = db.engine.Sync(ctx)
	}
	// Maintenance runs from the OnSyncComplete hook (see autosync.go).
	return summarize(result), err
}

// localEventHorizon matches web: synced events older than this leave the
// device; the server keeps its own copy. time.Duration is an int64 count of
// nanoseconds, so constants multiply like numbers.
const localEventHorizon = 7 * 24 * time.Hour

// maintain resends résumés that fit now (resumelimit.go) and trims history
// after a clean sync. Failures are logged, never
// surfaced: they only mean the local log stays a little longer.
func (s *Service) maintain(ctx context.Context, db *opened) {
	if err := s.retryRefusedResumes(ctx, db); err != nil && s.log != nil {
		s.log.Warn("store: resend refused resumes", "error", err)
	}
	if _, err := db.engine.PruneSyncedEvents(ctx, es.PruneOptions{OlderThan: localEventHorizon}); err != nil && s.log != nil {
		s.log.Warn("store: prune synced events", "error", err)
	}
	if _, err := db.engine.PruneRowVersions(ctx); err != nil && s.log != nil {
		s.log.Warn("store: prune row versions", "error", err)
	}
	if err := pruneEmbeddings(ctx, db); err != nil && s.log != nil {
		s.log.Warn("store: prune embeddings", "error", err)
	}
}

// Status is the durable sync state.
func (s *Service) Status() (es.SyncStatus, error) {
	db, err := s.current()
	if err != nil {
		return es.SyncStatus{}, err
	}
	return db.engine.SyncStatus(context.Background())
}

// SetSyncEnabled persists the device's managed-sync preference.
func (s *Service) SetSyncEnabled(enabled bool) error {
	db, err := s.current()
	if err != nil {
		return err
	}
	return db.engine.SetSyncEnabled(context.Background(), enabled)
}

// History returns this device's outbox and inbox.
func (s *Service) History() (History, error) {
	db, err := s.current()
	if err != nil {
		return History{}, err
	}
	ctx := context.Background()
	outbox, err := db.engine.Outbox(ctx)
	if err != nil {
		return History{}, err
	}
	inbox, err := db.engine.Inbox(ctx)
	if err != nil {
		return History{}, err
	}
	return History{Outbox: outbox, Inbox: inbox}, nil
}

// Forget drops events a history view squashed away; rows never change.
// Events not yet pushed are kept (counted in ForgetResult.Skipped).
func (s *Service) Forget(eventIDs []string) (es.ForgetResult, error) {
	db, err := s.current()
	if err != nil {
		return es.ForgetResult{}, err
	}
	return db.engine.ForgetEvents(context.Background(), eventIDs)
}
