package store

import (
	"context"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// The dead letter holds events sync gave up on: pushes the server rejected
// for good, pushes that ran out of retries, and pulled events that could not
// be applied here. The events page lists them so the user can retry or drop
// them. Each method is exported, so Wails generates a TypeScript function for
// it; the engine does the work and emits StatusEvent when something changed.

// DeadLetters returns every dead-lettered event, oldest first.
func (s *Service) DeadLetters() ([]es.DeadLetterEntry, error) {
	db, err := s.current()
	if err != nil {
		return nil, err
	}
	return db.engine.DeadLetters(context.Background())
}

// RetryDeadLetter sends a dead-lettered event through sync again and returns
// how many left the dead letter. An empty eventID retries all of them.
//
// Outbound events are pushed straight away, so this needs the network and a
// signed-in session; the engine returns es.ErrNoTransport when sync is not
// configured. Inbound events go back to the inbox and replay on the next sync.
func (s *Service) RetryDeadLetter(eventID string) (int, error) {
	db, err := s.current()
	if err != nil {
		return 0, err
	}
	return db.engine.RetryDeadLetter(context.Background(), eventID)
}

// DiscardDeadLetter drops a dead-lettered event without sending it and
// returns how many were dropped. An empty eventID discards all of them.
// Rows on this device are unchanged: a discarded local edit simply never
// reaches the server.
func (s *Service) DiscardDeadLetter(eventID string) (int, error) {
	db, err := s.current()
	if err != nil {
		return 0, err
	}
	return db.engine.DiscardDeadLetter(context.Background(), eventID)
}
