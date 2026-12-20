package store

import (
	"context"
	"path/filepath"
	"sync"
	"testing"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
	"github.com/tigawanna/locally-first/packages/event-sourced-go/mocksync"
)

// recordingTransport passes everything to a mock backend and keeps a copy of
// every pushed event, so a test can read what went over the wire.
type recordingTransport struct {
	*mocksync.Backend // embedding: Pull (and Push, overridden below) come from the backend
	mu                sync.Mutex
	pushed            []es.OutboundEvent
}

func (r *recordingTransport) Push(ctx context.Context, events []es.OutboundEvent) (es.PushResponse, error) {
	r.mu.Lock()
	r.pushed = append(r.pushed, events...)
	r.mu.Unlock()
	return r.Backend.Push(ctx, events)
}

func TestStampOwnersFillsOnlyEmptyOwners(t *testing.T) {
	events := []es.OutboundEvent{
		{EventID: "null", Payload: es.Payload{"id": "a", "userId": nil}},
		{EventID: "empty", Payload: es.Payload{"id": "b", "userId": ""}},
		{EventID: "owned", Payload: es.Payload{"id": "c", "userId": "someone-else"}},
		{EventID: "no-field", Payload: es.Payload{"id": "d"}},
	}
	target := &targetTransport{owner: func() string { return "uid-1" }}

	got := target.stampOwners(events)

	want := map[string]any{"null": "uid-1", "empty": "uid-1", "owned": "someone-else"}
	for _, event := range got {
		value, ok := event.Payload["userId"]
		if event.EventID == "no-field" {
			if ok {
				t.Errorf("no-field: userId added (%v); collections without an owner column stay as they are", value)
			}
			continue
		}
		if value != want[event.EventID] {
			t.Errorf("%s: userId = %v, want %v", event.EventID, value, want[event.EventID])
		}
	}
	// The engine still holds the originals; they must not change.
	if events[0].Payload["userId"] != nil || events[1].Payload["userId"] != "" {
		t.Fatalf("stampOwners changed the engine's events: %+v", events)
	}
}

func TestStampOwnersSignedOutSendsEventsAsIs(t *testing.T) {
	events := []es.OutboundEvent{{EventID: "a", Payload: es.Payload{"userId": nil}}}
	for name, target := range map[string]*targetTransport{
		"no source":  {},
		"signed out": {owner: func() string { return "" }},
	} {
		got := target.stampOwners(events)
		if got[0].Payload["userId"] != nil {
			t.Errorf("%s: userId = %v, want nil", name, got[0].Payload["userId"])
		}
	}
}

func TestSyncPushStampsTheSignedInOwner(t *testing.T) {
	transport := &recordingTransport{Backend: mocksync.New(mocksync.WithBackendID("test"))}
	service := NewService(filepath.Join(t.TempDir(), "owner.db"), transport, nil)
	SetOwnerSource(service, func() string { return "uid-1" })
	if err := service.Open(specs); err != nil {
		t.Fatal(err)
	}
	defer service.ServiceShutdown()

	if err := service.Apply([]Op{{
		Type:       OpInsert,
		Collection: "resumeSkill",
		Key:        "go",
		Row:        map[string]any{"id": "go", "name": "Go", "userId": nil},
	}}); err != nil {
		t.Fatal(err)
	}
	if summary, err := service.Sync(false); err != nil || summary.Pushed != 1 {
		t.Fatalf("sync: %+v %v", summary, err)
	}

	transport.mu.Lock()
	defer transport.mu.Unlock()
	if len(transport.pushed) != 1 || transport.pushed[0].Payload["userId"] != "uid-1" {
		t.Fatalf("pushed = %+v, want one event owned by uid-1", transport.pushed)
	}
	// The local row keeps its empty owner: only the wire copy is stamped.
	row, err := service.Get("resumeSkill", "go")
	if err != nil {
		t.Fatal(err)
	}
	if row["userId"] != nil {
		t.Fatalf("local row userId = %v, want nil", row["userId"])
	}
}
