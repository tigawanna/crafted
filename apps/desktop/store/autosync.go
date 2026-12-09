package store

import (
	"context"
	"time"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// autoSyncInterval catches remote edits even when this device writes nothing.
const autoSyncInterval = 2 * time.Minute

// SetSyncGate gives the store a check for "may this device talk to the
// server" (signed in). A package function, not a method, so Wails does not
// bind it. Without a gate the store never syncs in the background.
func SetSyncGate(s *Service, canSync func() bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.canSync = canSync
}

func (s *Service) gateOpen() bool {
	s.mu.Lock()
	canSync := s.canSync
	s.mu.Unlock()
	return canSync != nil && canSync()
}

// startAutoSync runs Sync when local edits appear, on an interval, and on
// SyncNow, but only while the gate is open. The engine's own SyncEnabled flag
// (the user's managed-sync preference) still decides whether a run pushes and
// pulls.
func (s *Service) startAutoSync(db *opened) {
	if s.transport == nil {
		return
	}
	auto, err := db.engine.StartAutoSync(context.Background(), es.AutoSyncOptions{
		Interval: autoSyncInterval,
		IsOnline: s.gateOpen,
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
	db, err := s.current()
	if err != nil {
		return
	}
	// Off the sync path: maintenance takes its own write transaction.
	go s.maintain(context.Background(), db)
}

// SyncNow runs a sync immediately (for "Sync now" and after signing in).
func (s *Service) SyncNow() (SyncSummary, error) {
	db, err := s.current()
	if err != nil {
		return SyncSummary{}, err
	}
	if db.auto == nil || !s.gateOpen() {
		return s.Sync(false)
	}
	result, err := db.auto.SyncNow(context.Background())
	return summarize(result), err
}

func summarize(result es.SyncResult) SyncSummary {
	summary := SyncSummary{Pushed: result.Pushed, Pulled: result.Pulled, Deferred: result.BatchHold != nil}
	for _, failure := range result.Errors {
		summary.Errors = append(summary.Errors, failure.Error())
	}
	return summary
}
