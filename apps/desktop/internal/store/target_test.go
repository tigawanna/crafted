package store

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"sync"
	"sync/atomic"
	"testing"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
	"github.com/tigawanna/locally-first/packages/event-sourced-go/mocksync"
)

// memorySecrets stands in for the OS keychain so tests never touch it.
type memorySecrets struct{ token string }

func (m *memorySecrets) Get() (string, error)   { return m.token, nil }
func (m *memorySecrets) Set(token string) error { m.token = token; return nil }
func (m *memorySecrets) Delete() error          { m.token = ""; return nil }

// customServer serves the sync contract over HTTP from a mock backend, like
// someone's self-hosted server, and records the Authorization header it saw.
type customServer struct {
	*httptest.Server // embedding: customServer gets Server's fields and methods
	backend          *mocksync.Backend
	mu               sync.Mutex
	auth             string
}

func newCustomServer(t *testing.T) *customServer {
	t.Helper()
	server := &customServer{backend: mocksync.New(mocksync.WithBackendID("custom"))}
	server.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		server.mu.Lock()
		server.auth = r.Header.Get("Authorization")
		server.mu.Unlock()
		var response any
		var err error
		if r.Method == http.MethodPost {
			var events []es.OutboundEvent
			if err = json.NewDecoder(r.Body).Decode(&events); err == nil {
				response, err = server.backend.Push(r.Context(), events)
			}
		} else {
			since, _ := strconv.ParseInt(r.URL.Query().Get("since"), 10, 64)
			response, err = server.backend.Pull(r.Context(), since)
		}
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		_ = json.NewEncoder(w).Encode(response)
	}))
	t.Cleanup(server.Close)
	return server
}

func openTargetService(t *testing.T) (*Service, *mocksync.Backend, *memorySecrets) {
	t.Helper()
	official := mocksync.New(mocksync.WithBackendID("official"))
	service := NewService(filepath.Join(t.TempDir(), "target.db"), official, nil)
	secrets := &memorySecrets{}
	service.secrets = secrets
	if err := service.Open(specs); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = service.ServiceShutdown() })
	return service, official, secrets
}

func TestSwitchingServersUploadsTheLibrary(t *testing.T) {
	service, official, secrets := openTargetService(t)
	custom := newCustomServer(t)
	writeSkills(t, service, "s1", "s2")
	if _, err := service.Sync(false); err != nil {
		t.Fatal(err)
	}

	result, err := service.SetSyncTarget(SyncTargetInput{URL: custom.URL + "/api/sync/events", Token: "secret"})
	if err != nil {
		t.Fatal(err)
	}
	if result.Uploaded != 2 {
		t.Fatalf("uploaded = %d, want 2", result.Uploaded)
	}
	if _, err := os.Stat(result.BackupPath); err != nil {
		t.Fatalf("backup missing: %v", err)
	}
	if rows, _ := service.List("resumeSkill"); len(rows) != 2 {
		t.Fatalf("rows after switch = %d, want the library kept", len(rows))
	}
	if !service.gateOpen() {
		t.Fatal("a custom server needs no Cravfted sign-in")
	}

	officialPushes := len(official.Events())
	if summary, err := service.Sync(false); err != nil || summary.Pushed != 2 {
		t.Fatalf("sync to custom = %+v, %v", summary, err)
	}
	if len(custom.backend.Events()) != 2 || custom.auth != "Bearer secret" || secrets.token != "secret" {
		t.Fatalf("custom got %d events with auth %q", len(custom.backend.Events()), custom.auth)
	}
	if len(official.Events()) != officialPushes {
		t.Fatal("nothing may go to the official server after switching away")
	}

	// Same URL, new token: saved, but the library does not move again.
	again, err := service.SetSyncTarget(SyncTargetInput{URL: custom.URL + "/api/sync/events", Token: "rotated"})
	if err != nil || again.Uploaded != 0 || secrets.token != "rotated" {
		t.Fatalf("token change = %+v, %v, token %q", again, err, secrets.token)
	}

	// Back to the official server: target and token are cleared.
	if _, err := service.SetSyncTarget(SyncTargetInput{}); err != nil {
		t.Fatal(err)
	}
	if info, _ := service.SyncTarget(); info.Custom || secrets.token != "" {
		t.Fatalf("after reset target = %+v, token %q", info, secrets.token)
	}
}

func TestSyncTargetRejectsUnsafeURLs(t *testing.T) {
	service, _, _ := openTargetService(t)
	for _, raw := range []string{"http://sync.example.com/api/sync/events", "ftp://x/y", "not a url"} {
		if _, err := service.SetSyncTarget(SyncTargetInput{URL: raw}); err == nil {
			t.Errorf("%q was accepted", raw)
		}
	}
}

func TestForwardAuthSendsTheSignInAndNeedsIt(t *testing.T) {
	service, _, _ := openTargetService(t)
	custom := newCustomServer(t)
	SetIDTokenSource(service, func() (string, error) { return "firebase-id-token", nil })
	// atomic.Bool, not a plain bool: the auto-sync goroutine reads the gate
	// while this test flips it, and the race detector flags a plain bool.
	var signedIn atomic.Bool
	SetSyncGate(service, signedIn.Load)
	writeSkills(t, service, "s1")

	_, err := service.SetSyncTarget(SyncTargetInput{
		URL: custom.URL + "/api/sync/events", Token: "ignored", ForwardAuth: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	if info, _ := service.SyncTarget(); !info.ForwardAuth {
		t.Fatalf("target = %+v, want forwardAuth saved", info)
	}
	if service.gateOpen() {
		t.Fatal("forwarding the sign-in must need a sign-in")
	}
	signedIn.Store(true)
	if !service.gateOpen() {
		t.Fatal("signed in: the gate should open")
	}
	if _, err := service.Sync(false); err != nil {
		t.Fatal(err)
	}
	if custom.auth != "Bearer firebase-id-token" {
		t.Fatalf("custom server saw %q, want the forwarded ID token", custom.auth)
	}

	// Turning forwarding off on the same URL goes back to the pasted token.
	if _, err := service.SetSyncTarget(SyncTargetInput{URL: custom.URL + "/api/sync/events", Token: "pasted"}); err != nil {
		t.Fatal(err)
	}
	writeSkills(t, service, "s2")
	if _, err := service.Sync(false); err != nil {
		t.Fatal(err)
	}
	if custom.auth != "Bearer pasted" {
		t.Fatalf("after opting out the server saw %q", custom.auth)
	}
}
