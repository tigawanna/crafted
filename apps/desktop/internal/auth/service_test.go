package auth

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"
)

type memStore struct {
	mu    sync.Mutex
	token string
}

func (m *memStore) Load() (string, error) { m.mu.Lock(); defer m.mu.Unlock(); return m.token, nil }
func (m *memStore) Save(t string) error   { m.mu.Lock(); defer m.mu.Unlock(); m.token = t; return nil }
func (m *memStore) Delete() error         { m.mu.Lock(); defer m.mu.Unlock(); m.token = ""; return nil }
func (m *memStore) Persistent() bool      { return true }

func fakeIDToken(uid string, n int) string {
	claims, _ := json.Marshal(map[string]any{"user_id": uid, "email": uid + "@example.com", "n": n})
	return "e30." + base64.RawURLEncoding.EncodeToString(claims) + ".sig"
}

// fakeBackend plays Nest (handoff) and the Firebase Auth emulator.
type fakeBackend struct {
	mu        sync.Mutex
	challenge string
	redirect  string
	refreshes int
}

func (f *fakeBackend) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	defer f.mu.Unlock()
	switch {
	case r.URL.Path == "/api/auth/desktop/token":
		var body map[string]string
		_ = json.NewDecoder(r.Body).Decode(&body)
		if body["code"] != "code-1" || s256(body["codeVerifier"]) != f.challenge || body["redirectUri"] != f.redirect {
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"code":"INVALID_GRANT"}`))
			return
		}
		f.challenge = "" // single use
		_, _ = w.Write([]byte(`{"customToken":"ct"}`))
	case strings.HasSuffix(r.URL.Path, "/v1/accounts:signInWithCustomToken"):
		_ = json.NewEncoder(w).Encode(map[string]string{
			"idToken": fakeIDToken("u1", 0), "refreshToken": "rt-0", "expiresIn": "3600",
		})
	case strings.HasSuffix(r.URL.Path, "/v1/token"):
		_ = r.ParseForm()
		if r.PostForm.Get("refresh_token") == "revoked" {
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"error":{"message":"TOKEN_EXPIRED"}}`))
			return
		}
		f.refreshes++
		_ = json.NewEncoder(w).Encode(map[string]string{
			"id_token": fakeIDToken("u1", f.refreshes), "refresh_token": "rt-" + string(rune('0'+f.refreshes)),
			"expires_in": "3600", "user_id": "u1",
		})
	default:
		http.NotFound(w, r)
	}
}

func newTestService(t *testing.T, store tokenStore) (*Service, *fakeBackend, chan SessionInfo) {
	backend := &fakeBackend{}
	server := httptest.NewServer(backend)
	t.Cleanup(server.Close)
	cfg := Config{
		APIBaseURL: server.URL, WebBaseURL: "https://web.example", FirebaseAPIKey: "k",
		EmulatorHost: strings.TrimPrefix(server.URL, "http://"), Scheme: "cravfted-dev",
	}
	s := NewService(cfg, slog.New(slog.DiscardHandler))
	s.store = store
	events := make(chan SessionInfo, 16)
	s.emit = func(info SessionInfo) { events <- info }
	return s, backend, events
}

// browser simulates the web page: it mints for the desktop's challenge, then
// follows the redirect with the code and state.
func browser(t *testing.T, backend *fakeBackend, state string, deliver func(callback string)) func(string) error {
	return func(raw string) error {
		u, err := url.Parse(raw)
		if err != nil {
			return err
		}
		q := u.Query()
		backend.mu.Lock()
		backend.challenge, backend.redirect = q.Get("codeChallenge"), q.Get("redirectUri")
		backend.mu.Unlock()
		if state == "" {
			state = q.Get("state")
		}
		go deliver(q.Get("redirectUri") + "?code=code-1&state=" + url.QueryEscape(state))
		return nil
	}
}

func waitFor(t *testing.T, events chan SessionInfo, match func(SessionInfo) bool) SessionInfo {
	t.Helper()
	timeout := time.After(5 * time.Second)
	for {
		select {
		case info := <-events:
			if match(info) {
				return info
			}
		case <-timeout:
			t.Fatal("timed out waiting for session event")
		}
	}
}

func TestLoopbackSignInRefreshAndSignOut(t *testing.T) {
	store := &memStore{}
	s, backend, events := newTestService(t, store)
	s.openURL = browser(t, backend, "", func(callback string) {
		res, err := http.Get(callback)
		if err == nil {
			res.Body.Close()
		}
	})
	if err := s.StartSignIn(true); err != nil {
		t.Fatal(err)
	}
	info := waitFor(t, events, func(i SessionInfo) bool { return i.Status == StatusAuthenticated })
	if info.User == nil || info.User.Email != "u1@example.com" || info.Pending {
		t.Fatalf("unexpected session %+v", info)
	}
	if store.token != "rt-0" {
		t.Fatalf("refresh token not stored: %q", store.token)
	}

	cached, _ := s.GetIdToken(false)
	fresh, err := s.GetIdToken(true)
	if err != nil || fresh == cached || store.token != "rt-1" {
		t.Fatalf("force refresh: %v, rotated=%q", err, store.token)
	}

	if err := s.SignOut(); err != nil || store.token != "" {
		t.Fatalf("sign out: %v, token=%q", err, store.token)
	}
	if token, _ := s.GetIdToken(false); token != "" {
		t.Fatal("token after sign out")
	}
}

func TestDeepLinkRejectsWrongState(t *testing.T) {
	s, backend, events := newTestService(t, &memStore{})
	s.deepLinks = true // As on a packaged install with the scheme registered.
	s.openURL = browser(t, backend, "forged-state-value", s.handleDeepLink)
	if err := s.StartSignIn(false); err != nil {
		t.Fatal(err)
	}
	info := waitFor(t, events, func(i SessionInfo) bool { return i.Error != "" })
	if info.Status == StatusAuthenticated || info.Pending {
		t.Fatalf("forged state signed in: %+v", info)
	}
}

func TestRestoreRevokedTokenSignsOut(t *testing.T) {
	store := &memStore{token: "revoked"}
	s, _, events := newTestService(t, store)
	s.restore(context.Background())
	info := waitFor(t, events, func(SessionInfo) bool { return true })
	if info.Status != StatusUnauthenticated || store.token != "" {
		t.Fatalf("revoked restore: %+v token=%q", info, store.token)
	}
}

func TestStartSignInFallsBackToLoopbackWithoutDeepLinks(t *testing.T) {
	s, backend, events := newTestService(t, &memStore{})
	s.deepLinks = false
	s.openURL = browser(t, backend, "", func(callback string) {
		if !strings.HasPrefix(callback, "http://127.0.0.1:") {
			t.Errorf("expected loopback callback, got %q", callback)
			return
		}
		res, err := http.Get(callback)
		if err == nil {
			res.Body.Close()
		}
	})
	if err := s.StartSignIn(false); err != nil {
		t.Fatal(err)
	}
	waitFor(t, events, func(i SessionInfo) bool { return i.Status == StatusAuthenticated })
}

func TestDeepLinksUsable(t *testing.T) {
	if (Config{Scheme: "cravfted", ForceLoopback: true}).DeepLinksUsable() {
		t.Error("ForceLoopback must disable deep links")
	}
	if (Config{Scheme: "cravfted", DevServer: true}).DeepLinksUsable() {
		t.Error("a wails3 dev run must disable deep links")
	}
}

func TestHTTPErrorKeepsDetailsWithoutQuery(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusServiceUnavailable)
		_, _ = w.Write([]byte(`{"statusCode":503,"code":"CUSTOM_TOKEN_UNAVAILABLE","message":"cannot sign"}`))
	}))
	defer server.Close()
	err := newJSONClient().postJSON(context.Background(), server.URL+"/api/x?key=secret", map[string]string{}, &struct{}{})
	got := err.Error()
	if !strings.Contains(got, "/api/x") || !strings.Contains(got, "503") ||
		!strings.Contains(got, "CUSTOM_TOKEN_UNAVAILABLE") || !strings.Contains(got, "cannot sign") {
		t.Fatalf("missing detail: %q", got)
	}
	if strings.Contains(got, "secret") {
		t.Fatalf("query leaked into error: %q", got)
	}
}
