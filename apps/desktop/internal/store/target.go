package store

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"sync"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
	"github.com/zalando/go-keyring"
)

// targetTransport is the es.Transport the engine holds. The engine is given a
// transport once, at Open, so instead of swapping transports this one picks
// the server on every request: the official one, or the custom one the user
// set in Settings. It satisfies es.Transport implicitly, by having Push and Pull.
type targetTransport struct {
	official es.Transport // nil when the build has no sync configured
	// idToken returns the Cravfted (Firebase) ID token. Set once before Open
	// (SetIDTokenSource); used only when the user opts into forwarding it.
	idToken func() (string, error)
	// owner returns the signed-in user's id ("" when signed out). Set once
	// before Open (SetOwnerSource); Push stamps it on events with no owner.
	owner func() string

	// mu guards custom. Every Push/Pull reads it and SetSyncTarget writes it,
	// from different goroutines. The lock is held only to copy the pointer,
	// never during the HTTP request, so a slow server cannot block a switch.
	mu      sync.Mutex
	custom  *es.HTTPTransport // nil: use official
	forward bool              // custom server gets the Cravfted ID token
}

// targetConfig is one saved choice of server. The zero value (URL "") is the
// official server.
type targetConfig struct {
	URL         string
	Token       string // pasted token; ignored when ForwardAuth is set
	ForwardAuth bool
}

// SetIDTokenSource gives the store the Cravfted ID token for servers the user
// lets it forward to. A package function, so Wails does not bind it.
func SetIDTokenSource(s *Service, idToken func() (string, error)) {
	if s.target != nil {
		s.target.idToken = idToken
	}
}

func (t *targetTransport) current() (es.Transport, error) {
	t.mu.Lock()
	custom := t.custom
	t.mu.Unlock()
	if custom != nil {
		return *custom, nil
	}
	if t.official == nil {
		return nil, es.ErrNoTransport
	}
	return t.official, nil
}

func (t *targetTransport) Push(ctx context.Context, events []es.OutboundEvent) (es.PushResponse, error) {
	transport, err := t.current()
	if err != nil {
		return es.PushResponse{}, err
	}
	return transport.Push(ctx, t.stampOwners(events))
}

func (t *targetTransport) Pull(ctx context.Context, since int64) (es.PullResponse, error) {
	transport, err := t.current()
	if err != nil {
		return es.PullResponse{}, err
	}
	return transport.Pull(ctx, since)
}

// mode reports whether a custom server is in use, and whether it is sent the
// Cravfted sign-in (then syncing needs a sign-in, like the official server).
func (t *targetTransport) mode() (custom bool, forward bool) {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.custom != nil, t.forward
}

// set points the transport at cfg.URL, or back at the official server when
// it is "". By default a custom server gets only the pasted token: the
// Firebase ID token would work against the Cravfted API too, so it is sent
// only when the user opts in (cfg.ForwardAuth).
func (t *targetTransport) set(cfg targetConfig) {
	var custom *es.HTTPTransport
	if cfg.URL != "" {
		custom = &es.HTTPTransport{
			PushURL: cfg.URL,
			PullURL: cfg.URL,
			// A closure over cfg and t: called before every request, so a
			// forwarded ID token is always the current (refreshed) one.
			Headers: func(context.Context) (map[string]string, error) {
				token := cfg.Token
				if cfg.ForwardAuth {
					if t.idToken == nil {
						return nil, errors.New("store: no Cravfted sign-in to forward")
					}
					var err error
					if token, err = t.idToken(); err != nil {
						return nil, err
					}
				}
				if token == "" {
					return nil, nil // no Authorization header at all
				}
				return map[string]string{"Authorization": "Bearer " + token}, nil
			},
		}
	}
	t.mu.Lock()
	t.custom = custom
	t.forward = custom != nil && cfg.ForwardAuth
	t.mu.Unlock()
}

// validateTargetURL accepts the full events endpoint of a server speaking the
// Cravfted sync contract (POST and GET on one URL). Plain http is only allowed
// for this machine: elsewhere the token would cross the network in the clear.
func validateTargetURL(raw string) (string, error) {
	trimmed := strings.TrimSpace(raw)
	parsed, err := url.Parse(trimmed)
	if err != nil || parsed.Host == "" {
		return "", fmt.Errorf("store: %q is not a URL", raw)
	}
	local := parsed.Hostname() == "localhost" || parsed.Hostname() == "127.0.0.1" || parsed.Hostname() == "::1"
	switch {
	case parsed.Scheme == "https":
	case parsed.Scheme == "http" && local:
	default:
		return "", errors.New("store: the sync URL must use https (http only for localhost)")
	}
	return strings.TrimSuffix(trimmed, "/"), nil
}

// secretStore keeps the custom server's access token. An interface (any type
// with these methods satisfies it) so tests can swap in a map instead of the
// real OS keychain.
type secretStore interface {
	Get() (string, error)
	Set(token string) error
	Delete() error
}

const (
	keychainService = "com.cravfted.desktop" // same service as the auth package
	keychainUser    = "custom-sync-token"
)

// keychainSecrets is the OS keychain (Keychain, Credential Manager, Secret
// Service). An empty struct: it has no state, only methods.
type keychainSecrets struct{}

func (keychainSecrets) Get() (string, error) {
	token, err := keyring.Get(keychainService, keychainUser)
	if errors.Is(err, keyring.ErrNotFound) {
		return "", nil // never saved: no token, not an error
	}
	return token, err
}

func (keychainSecrets) Set(token string) error {
	return keyring.Set(keychainService, keychainUser, token)
}

func (keychainSecrets) Delete() error {
	err := keyring.Delete(keychainService, keychainUser)
	if errors.Is(err, keyring.ErrNotFound) {
		return nil
	}
	return err
}
