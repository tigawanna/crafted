package store

import (
	"fmt"
	"path/filepath"
	"testing"
	"time"

	"github.com/tigawanna/locally-first/packages/event-sourced-go/mocksync"
)

// TestShutdownDoesNotDeadlockWithAutoSync opens and immediately shuts down a
// syncing store many times. Auto-sync's first run fires right after Open and
// calls back into the service (the sync gate takes s.mu). If ServiceShutdown
// held s.mu while waiting for auto-sync to stop, the two would wait on each
// other forever.
func TestShutdownDoesNotDeadlockWithAutoSync(t *testing.T) {
	dir := t.TempDir()
	for attempt := 0; attempt < 50; attempt++ {
		backend := mocksync.New(mocksync.WithBackendID("test"))
		path := filepath.Join(dir, fmt.Sprintf("shutdown-%d.db", attempt))
		service := NewService(path, backend, nil)
		SetSyncGate(service, func() bool { return true })
		if err := service.Open(specs); err != nil {
			t.Fatal(err)
		}

		// A channel plus select is Go's way to put a timeout on a call that
		// might never return.
		done := make(chan error, 1)
		go func() { done <- service.ServiceShutdown() }()
		select {
		case err := <-done:
			if err != nil {
				t.Fatal(err)
			}
		case <-time.After(5 * time.Second):
			t.Fatalf("attempt %d: ServiceShutdown deadlocked with auto-sync", attempt)
		}
	}
}
