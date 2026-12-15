package store

import (
	"path/filepath"
	"testing"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
	"github.com/tigawanna/locally-first/packages/event-sourced-go/mocksync"
)

// rejectingService opens a store whose mock server refuses every push of key
// "bad" for as long as *reject is true. reject is a pointer so the test can
// flip it after the service exists; the closure below reads it on each push.
func rejectingService(t *testing.T, reject *bool) *Service {
	t.Helper()
	permanent := false
	backend := mocksync.New(mocksync.WithRejectPush(func(event es.OutboundEvent, _ int) *es.PushFailure {
		if !*reject || event.Key != "bad" {
			return nil // nil accepts the event
		}
		// Retryable false: the engine dead-letters at once instead of backing off.
		return &es.PushFailure{EventID: event.EventID, Message: "name is too long", Code: "VALIDATION", Retryable: &permanent}
	}))
	service := NewService(filepath.Join(t.TempDir(), "deadletter.db"), backend, nil)
	if err := service.Open(specs); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = service.ServiceShutdown() })
	return service
}

func writeSkills(t *testing.T, service *Service, keys ...string) { // ...string: variadic, keys is a []string
	t.Helper()
	ops := make([]Op, 0, len(keys))
	for _, key := range keys {
		ops = append(ops, Op{Type: OpInsert, Collection: "resumeSkill", Key: key, Row: map[string]any{"id": key, "name": key}})
	}
	if err := service.Apply(ops); err != nil {
		t.Fatal(err)
	}
}

func TestRejectedPushLandsInDeadLetterAndCanBeDiscarded(t *testing.T) {
	reject := true
	service := rejectingService(t, &reject)
	writeSkills(t, service, "good", "bad")

	summary, _ := service.Sync(false)
	if summary.Pushed != 1 {
		t.Fatalf("pushed = %d, want 1 (the accepted event)", summary.Pushed)
	}
	letters, err := service.DeadLetters()
	if err != nil {
		t.Fatal(err)
	}
	if len(letters) != 1 || letters[0].Key != "bad" || letters[0].Message != "name is too long" {
		t.Fatalf("dead letters = %+v, want the rejected event with the server's message", letters)
	}
	if status, _ := service.Status(); status.DeadLetterCount != 1 {
		t.Fatalf("status dead-letter count = %d, want 1", status.DeadLetterCount)
	}

	discarded, err := service.DiscardDeadLetter(letters[0].EventID)
	if err != nil || discarded != 1 {
		t.Fatalf("discard = %d, %v; want 1, nil", discarded, err)
	}
	if letters, _ := service.DeadLetters(); len(letters) != 0 {
		t.Fatalf("dead letters after discard = %d, want 0", len(letters))
	}
}

func TestRetryAllPushesDeadLettersAgain(t *testing.T) {
	reject := true
	service := rejectingService(t, &reject)
	writeSkills(t, service, "bad")
	_, _ = service.Sync(false) // the error is expected: the push was rejected

	reject = false                              // the server now accepts it
	retried, err := service.RetryDeadLetter("") // "" means every dead letter
	if err != nil || retried != 1 {
		t.Fatalf("retry = %d, %v; want 1, nil", retried, err)
	}
	if letters, _ := service.DeadLetters(); len(letters) != 0 {
		t.Fatalf("dead letters after retry = %d, want 0", len(letters))
	}
}
