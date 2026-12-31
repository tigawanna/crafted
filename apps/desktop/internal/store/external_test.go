package store

import (
	"path/filepath"
	"sync"
	"testing"
	"time"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// changeLog collects the changes a Service emits. The engine and the external
// watch call emit from their own goroutines, so the slice needs a mutex.
type changeLog struct {
	mu      sync.Mutex
	changes []es.Change
}

func (l *changeLog) add(c es.Change) {
	l.mu.Lock()
	l.changes = append(l.changes, c)
	l.mu.Unlock()
}

func (l *changeLog) keys(collection string) []string {
	l.mu.Lock()
	defer l.mu.Unlock()
	var keys []string
	for _, c := range l.changes {
		if c.Collection == collection {
			keys = append(keys, c.Key.(string))
		}
	}
	return keys
}

// The app (emit set) and a headless process (no emit) share one file, as with
// the window open and `cravfted mcp` running. A row the headless one writes
// must reach the app's subscribers; the app's own writes must not echo twice.
func TestExternalWritesReachTheApp(t *testing.T) {
	path := filepath.Join(t.TempDir(), "CraVfted", "local.db")
	// Poll fast so the test doesn't wait a whole second. Set before Open, which
	// starts the poll goroutine, so no goroutine reads it while it changes.
	defer func(was time.Duration) { externalPoll = was }(externalPoll)
	externalPoll = 100 * time.Millisecond

	var log changeLog
	app := NewService(path, nil, nil)
	app.emit = log.add // what ServiceStartup sets in the real app
	if err := app.Open(specs); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = app.ServiceShutdown() })

	headless := NewService(path, nil, nil)
	SetCompactOnWrite(headless, false)
	if err := headless.Open(specs); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = headless.ServiceShutdown() })

	if err := app.Apply([]Op{{Type: OpInsert, Collection: "resume", Key: "mine", Row: map[string]any{"id": "mine", "userId": "", "name": "App"}}}); err != nil {
		t.Fatal(err)
	}
	if err := headless.Apply([]Op{{Type: OpInsert, Collection: "resume", Key: "theirs", Row: map[string]any{"id": "theirs", "userId": "", "name": "MCP"}}}); err != nil {
		t.Fatal(err)
	}

	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		if contains(log.keys("resume"), "theirs") {
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	// One more poll, so a duplicate of "mine" would have shown up by now.
	time.Sleep(externalPoll + 200*time.Millisecond)

	got := log.keys("resume")
	if count(got, "theirs") != 1 {
		t.Fatalf("headless write reached the app %d times, want 1 (changes %v)", count(got, "theirs"), got)
	}
	if count(got, "mine") != 1 {
		t.Fatalf("app's own write emitted %d times, want 1 (changes %v)", count(got, "mine"), got)
	}
}

func contains(keys []string, key string) bool { return count(keys, key) > 0 }

func count(keys []string, key string) int {
	n := 0
	for _, k := range keys {
		if k == key {
			n++
		}
	}
	return n
}
