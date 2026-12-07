package auth

import (
	"context"
	"log/slog"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// ChangedEvent fires with a SessionInfo whenever the session changes.
const ChangedEvent = "auth:changed"

// Status mirrors the web AuthSnapshot status.
type Status string

const (
	StatusLoading         Status = "loading"
	StatusAuthenticated   Status = "authenticated"
	StatusUnauthenticated Status = "unauthenticated"
)

// SessionInfo is the frontend's view of the session. Tokens are not in it.
type SessionInfo struct {
	Status Status `json:"status"`
	User   *User  `json:"user"`
	// Persistent is false when the keychain is unavailable (session-only).
	Persistent bool `json:"persistent"`
	// Pending is true while a browser sign-in is in flight.
	Pending bool `json:"pending"`
	// DeepLinks is false when this device signs in through loopback only.
	DeepLinks bool   `json:"deepLinks"`
	Error     string `json:"error"`
}

// Service is bound to the frontend via Wails. Firebase refresh tokens stay in
// Go and the OS keychain; the WebView only ever sees short-lived ID tokens.
type Service struct {
	cfg      Config
	firebase *firebaseClient
	handoff  *handoffClient
	store    tokenStore
	openURL  func(string) error
	emit     func(SessionInfo)
	// deepLinks is detected once at startup; see Config.DeepLinksUsable.
	deepLinks bool
	// onSignedIn runs after a browser sign-in completes (e.g. focus the window).
	onSignedIn func()
	log        *slog.Logger

	mu        sync.Mutex
	status    Status
	session   *firebaseSession
	pending   *attempt
	lastError string
	refreshMu sync.Mutex
}

// NewService wires real clients. Wails hooks are attached in ServiceStartup.
// Logs never include tokens, codes, or verifiers.
func NewService(cfg Config, log *slog.Logger) *Service {
	http := newJSONClient()
	s := &Service{
		cfg:        cfg,
		firebase:   newFirebaseClient(cfg, http),
		handoff:    &handoffClient{http: http, apiBase: cfg.APIBaseURL},
		store:      newKeychainStore(),
		openURL:    func(string) error { return nil },
		emit:       func(SessionInfo) {},
		onSignedIn: func() {},
		status:     StatusLoading,
		deepLinks:  cfg.DeepLinksUsable(),
		log:        log.With("component", "auth"),
	}
	s.log.Info("auth configured",
		"apiBaseURL", cfg.APIBaseURL, "webBaseURL", cfg.WebBaseURL,
		"scheme", cfg.Scheme, "deepLinks", s.deepLinks, "emulator", cfg.EmulatorHost != "")
	return s
}

// OnSignedIn sets a callback for completed browser sign-ins. A function, not a
// method, so Wails does not try to bind it.
func OnSignedIn(s *Service, callback func()) {
	s.onSignedIn = callback
}

// ServiceStartup attaches the browser opener and event emitter, then restores
// a saved session from the keychain.
func (s *Service) ServiceStartup(ctx context.Context, _ application.ServiceOptions) error {
	app := application.Get()
	s.openURL = app.Browser.OpenURL
	s.emit = func(info SessionInfo) { app.Event.Emit(ChangedEvent, info) }
	go s.restore(ctx)
	return nil
}

// Session returns the current state without network calls.
func (s *Service) Session() SessionInfo {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.infoLocked()
}

// StartSignIn opens the browser. It uses the 127.0.0.1 loopback callback when
// useLoopback is set or deep links are not usable here (dev run, unregistered
// scheme, CRAVFTED_AUTH_LOOPBACK=1); otherwise the cravfted:// deep link.
func (s *Service) StartSignIn(useLoopback bool) error {
	return s.startSignIn(useLoopback || !s.deepLinks)
}

// CancelSignIn abandons an in-flight browser sign-in.
func (s *Service) CancelSignIn() {
	s.mu.Lock()
	s.clearPendingLocked()
	info := s.infoLocked()
	s.mu.Unlock()
	s.emit(info)
}

// GetIdToken returns a valid Firebase ID token for Nest calls, or "" when
// signed out. force refreshes even if the cached token is still valid.
func (s *Service) GetIdToken(force bool) (string, error) {
	return s.idToken(context.Background(), force)
}

// SignOut forgets the session. Local data on the device is kept.
func (s *Service) SignOut() error {
	err := s.store.Delete()
	s.mu.Lock()
	s.clearPendingLocked()
	s.session = nil
	s.status = StatusUnauthenticated
	s.lastError = ""
	info := s.infoLocked()
	s.mu.Unlock()
	s.emit(info)
	return err
}

func (s *Service) infoLocked() SessionInfo {
	info := SessionInfo{
		Status:     s.status,
		Persistent: s.store.Persistent(),
		Pending:    s.pending != nil,
		DeepLinks:  s.deepLinks,
		Error:      s.lastError,
	}
	if s.session != nil {
		if user, err := userFromIDToken(s.session.IDToken); err == nil {
			info.User = &user
		}
	}
	return info
}
