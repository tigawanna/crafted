package store

import (
	"context"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"sync/atomic"
	"testing"

	"github.com/tigawanna/locally-first/packages/event-sourced-go/mocksync"
)

// fakeAccess answers from *allowed and counts the requests it would have sent.
func fakeAccess(allowed *atomic.Bool, calls *atomic.Int32) *AccessCheck {
	return &AccessCheck{fetch: func(context.Context) (SyncAccess, error) {
		calls.Add(1)
		if allowed.Load() {
			return SyncAccess{Checked: true, Allowed: true}, nil
		}
		return SyncAccess{Checked: true, Reason: "PREMIUM_REQUIRED", Message: accessMessages["PREMIUM_REQUIRED"]}, nil
	}}
}

func TestRefusedSyncSendsNothing(t *testing.T) {
	backend := mocksync.New(mocksync.WithBackendID("test"))
	service := NewService(filepath.Join(t.TempDir(), "access.db"), backend, nil)
	SetSyncGate(service, func() bool { return true })
	var allowed atomic.Bool
	var calls atomic.Int32
	SetSyncAccess(service, fakeAccess(&allowed, &calls))
	if err := service.Open(specs); err != nil {
		t.Fatal(err)
	}
	defer service.ServiceShutdown()
	if err := service.Apply([]Op{{Type: OpInsert, Collection: "resumeSkill", Key: "s1", Row: map[string]any{"id": "s1", "name": "Go"}}}); err != nil {
		t.Fatal(err)
	}

	summary, err := service.SyncNow()
	if err != nil || len(summary.Errors) != 1 || summary.Errors[0] != accessMessages["PREMIUM_REQUIRED"] {
		t.Fatalf("refused SyncNow: %+v %v", summary, err)
	}
	if backend.PushCalls() != 0 {
		t.Fatalf("refused user pushed %d batches", backend.PushCalls())
	}
	if schedule := service.SyncSchedule(); schedule.Active || schedule.Paused == "" {
		t.Fatalf("schedule should show the refusal: %+v", schedule)
	}

	allowed.Store(true)
	summary, err = service.SyncNow()
	if err != nil || summary.Pushed != 1 {
		t.Fatalf("allowed SyncNow: %+v %v", summary, err)
	}
	if schedule := service.SyncSchedule(); schedule.Paused != "" {
		t.Fatalf("schedule still paused after access: %+v", schedule)
	}
}

func TestAccessCheckCachesUntilTheNextSlot(t *testing.T) {
	var allowed atomic.Bool
	var calls atomic.Int32
	check := fakeAccess(&allowed, &calls)
	for range 3 { // range over an int (Go 1.22+): runs 3 times
		if _, err := check.check(context.Background()); err != nil {
			t.Fatal(err)
		}
	}
	if calls.Load() != 1 {
		t.Fatalf("asked the server %d times in one slot", calls.Load())
	}
	check.reset()
	_, _ = check.check(context.Background())
	if calls.Load() != 2 {
		t.Fatalf("reset should ask again; asked %d times", calls.Load())
	}
}

func TestFetchAccessReadsTheServer(t *testing.T) {
	cases := []struct {
		name   string
		status int
		body   string
		want   SyncAccess
	}{
		{"allowed", 200, `{"allowed":true,"reason":null}`, SyncAccess{Checked: true, Allowed: true}},
		{"overdrawn", 200, `{"allowed":false,"reason":"CREDITS_OVERDRAWN"}`,
			SyncAccess{Checked: true, Reason: "CREDITS_OVERDRAWN", Message: accessMessages["CREDITS_OVERDRAWN"]}},
		{"older server", 404, ``, SyncAccess{Checked: true, Allowed: true}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			var auth string
			// httptest.NewServer starts a real HTTP server on a free local port.
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				auth = r.Header.Get("Authorization")
				w.WriteHeader(tc.status)
				_, _ = w.Write([]byte(tc.body))
			}))
			defer server.Close()

			check := NewAccessCheck(server.URL, func() (string, error) { return "tok", nil })
			got, err := check.check(context.Background())
			if err != nil || got != tc.want {
				t.Fatalf("got %+v %v, want %+v", got, err, tc.want)
			}
			if auth != "Bearer tok" {
				t.Fatalf("Authorization = %q", auth)
			}
		})
	}

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusBadGateway)
	}))
	defer server.Close()
	if _, err := NewAccessCheck(server.URL, func() (string, error) { return "", nil }).check(context.Background()); err == nil {
		t.Fatal("a 502 should be an error, not an answer")
	}
}
