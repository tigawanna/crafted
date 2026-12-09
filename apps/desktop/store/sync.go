package store

import (
	"context"
	"time"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// Sync pushes then pulls. With no transport it returns an error.
func (s *Service) Sync(manual bool) (SyncSummary, error) {
	db, err := s.current()
	if err != nil {
		return SyncSummary{}, err
	}
	ctx := context.Background()
	var result es.SyncResult
	if manual {
		var manualResult es.ManualSyncResult
		manualResult, err = db.engine.ManualSync(ctx)
		result = manualResult.SyncResult
	} else {
		result, err = db.engine.Sync(ctx)
	}
	summary := SyncSummary{Pushed: result.Pushed, Pulled: result.Pulled, Deferred: result.BatchHold != nil}
	for _, failure := range result.Errors {
		summary.Errors = append(summary.Errors, failure.Error())
	}
	if err == nil && len(result.Errors) == 0 && result.BatchHold == nil {
		s.maintain(ctx, db)
	}
	return summary, err
}

// localEventHorizon matches web: synced events older than this leave the
// device; the server keeps its own copy.
const localEventHorizon = 7 * 24 * time.Hour

// maintain trims history after a clean sync. Failures are logged, never
// surfaced: they only mean the local log stays a little longer.
func (s *Service) maintain(ctx context.Context, db *opened) {
	if _, err := db.engine.PruneSyncedEvents(ctx, es.PruneOptions{OlderThan: localEventHorizon}); err != nil && s.log != nil {
		s.log.Warn("store: prune synced events", "error", err)
	}
	if _, err := db.engine.PruneRowVersions(ctx); err != nil && s.log != nil {
		s.log.Warn("store: prune row versions", "error", err)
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
func (s *Service) Forget(eventIDs []string) (es.ForgetResult, error) {
	db, err := s.current()
	if err != nil {
		return es.ForgetResult{}, err
	}
	return db.engine.ForgetEvents(context.Background(), eventIDs)
}
