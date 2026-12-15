package store

import (
	"context"
	"strings"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// ResetChange is the es.Change type sent once per synced collection after
// ResetLocalData. The engine wipes rows without writing events, so there is
// no per-row change to report; this one tells each frontend collection to
// reload everything instead of the usual single key.
const ResetChange = "reset"

// ResetResult is what ResetLocalData reports to the frontend. The engine's
// es.ResetResult has no json tags, so it would cross the bridge with Go's
// capitalized field names; this copy fixes the keys.
type ResetResult struct {
	RemovedRows      int    `json:"removedRows"`
	DiscardedPending int    `json:"discardedPending"`
	ClientID         string `json:"clientId"` // the device's new identity
}

// ResetLocalData drops every synced row on this device without recording a
// single event: nothing is pushed, so the account is never told to delete
// anything. Unpushed changes, the inbox, the dead letter and the pull cursor
// go too, so the next sync downloads the account's copy from scratch.
// LocalOnly collections (settings) are kept.
func (s *Service) ResetLocalData() (ResetResult, error) {
	db, err := s.current()
	if err != nil {
		return ResetResult{}, err
	}
	result, err := db.engine.ResetLocalReplica(context.Background(), es.ResetOptions{DiscardPending: true})
	if err != nil {
		return ResetResult{}, err
	}
	if s.emit != nil {
		for _, id := range db.synced {
			s.emit(es.Change{Collection: id, Type: ResetChange, Origin: "local"})
		}
	}
	return ResetResult{
		RemovedRows:      result.RemovedRows,
		DiscardedPending: result.DiscardedPending,
		ClientID:         result.ClientID,
	}, nil
}

// DiscardPending drops outbox events that have not been pushed, so they never
// reach the server, and returns how many went. No ids means all of them.
// Rows keep the discarded changes: to get back in step with the account,
// use ResetLocalData instead.
//
// event-sourced-go v0.1.0 has no API for this, so it runs one DELETE through
// engine.Transact, the engine's own write transaction (so it queues behind any
// write the engine is making). It cannot wait for a push already on the wire:
// an event that left in that push still reaches the server.
func (s *Service) DiscardPending(eventIDs []string) (int, error) {
	db, err := s.current()
	if err != nil {
		return 0, err
	}
	ctx := context.Background()
	outbox := es.Schema{Prefix: es.DefaultSchemaPrefix}.Outbox()
	statement := "DELETE FROM " + outbox + " WHERE is_synced = 0"
	args := make([]any, 0, len(eventIDs))
	if len(eventIDs) > 0 {
		// One "?" per id: placeholders keep the ids out of the SQL text.
		statement += " AND event_id IN (" + strings.TrimSuffix(strings.Repeat("?,", len(eventIDs)), ",") + ")"
		for _, id := range eventIDs {
			args = append(args, id)
		}
	}
	var discarded int64
	err = db.engine.Transact(ctx, func(tx es.Executor) error {
		// args... spreads the slice into ExecContext's variadic parameter.
		result, err := tx.ExecContext(ctx, statement, args...)
		if err != nil {
			return err
		}
		discarded, err = result.RowsAffected()
		return err
	})
	if err != nil {
		return 0, err
	}
	// The engine did not make this change, so it will not announce it; send
	// store:status ourselves so the events page and status bar update.
	if status, err := db.engine.SyncStatus(ctx); err == nil && s.emitState != nil {
		s.emitState(status)
	}
	return int(discarded), nil
}
