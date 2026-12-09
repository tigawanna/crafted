package store

import (
	"path/filepath"
	"sync/atomic"
	"testing"
	"time"

	"github.com/tigawanna/locally-first/packages/event-sourced-go/mocksync"
)

func TestBackgroundSyncWaitsForTheGate(t *testing.T) {
	backend := mocksync.New(mocksync.WithBackendID("test"))
	service := NewService(filepath.Join(t.TempDir(), "auto.db"), backend, nil)
	var signedIn atomic.Bool
	SetSyncGate(service, signedIn.Load)
	if err := service.Open(specs); err != nil {
		t.Fatal(err)
	}
	defer service.ServiceShutdown()

	if err := service.Apply([]Op{{Type: OpInsert, Collection: "resumeSkill", Key: "s1", Row: map[string]any{"id": "s1", "name": "Go"}}}); err != nil {
		t.Fatal(err)
	}
	time.Sleep(400 * time.Millisecond) // past the auto-sync debounce
	if backend.PushCalls() != 0 || backend.PullCalls() != 0 {
		t.Fatalf("signed out: %d pushes, %d pulls", backend.PushCalls(), backend.PullCalls())
	}

	signedIn.Store(true)
	summary, err := service.SyncNow()
	if err != nil || summary.Pushed != 1 {
		t.Fatalf("signed in SyncNow: %+v %v", summary, err)
	}
}
