package store

import (
	"context"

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
	return summary, err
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
