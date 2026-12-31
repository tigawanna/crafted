package store

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"
)

// ResumeUsage is the user's credit balance: résumés held on the server against
// the number their plan allows.
type ResumeUsage struct {
	Used  int `json:"used"`
	Limit int `json:"limit"`
}

// SyncAccess is the server's answer to "may this user sync right now?"
// (GET /api/sync/access). Checked is false before the first answer.
//
// The `json:"..."` text after each field is a struct tag: metadata that
// encoding/json (and Wails, when it generates TypeScript) reads to pick the
// field's JSON name.
type SyncAccess struct {
	Checked bool   `json:"checked"`
	Allowed bool   `json:"allowed"`
	Reason  string `json:"reason"`  // "" when allowed
	Message string `json:"message"` // a sentence for the UI; "" when allowed
	// Resumes is a pointer so it can be absent: nil when refused, or from a
	// server that does not count résumés.
	Resumes *ResumeUsage `json:"resumes"`
}

var accessMessages = map[string]string{
	"EMAIL_UNVERIFIED":  "Verify your email to sync.",
	"PREMIUM_REQUIRED":  "Sync is part of premium. Join the waitlist to get it.",
	"CREDITS_OVERDRAWN": "You're out of credits this month. Sync resumes when credits do.",
}

// AccessCheck is the sync preflight: one tiny request per slot, so a user the
// server would refuse never uploads a batch (the server enforces the same
// rule on push, since a client could skip this).
type AccessCheck struct {
	// fetch asks the server. A field holding a function, so tests can swap in
	// a fake without an HTTP server.
	fetch func(ctx context.Context) (SyncAccess, error)

	// mu guards last and until. Every slot run (the auto-sync goroutine),
	// "Sync now" (a Wails call) and the schedule poll (another Wails call)
	// read them from different goroutines. The lock is held only to copy or
	// store these two values, never during the HTTP request: a slow server
	// would otherwise block the schedule poll, and with it the UI, for as
	// long as the request took.
	mu    sync.Mutex
	last  SyncAccess
	until time.Time // the answer is reused until this instant (the next slot)
}

// NewAccessCheck asks apiBaseURL + /api/sync/access with the current ID token.
func NewAccessCheck(apiBaseURL string, token func() (string, error)) *AccessCheck {
	client := &http.Client{Timeout: 15 * time.Second}
	url := apiBaseURL + "/api/sync/access"
	return &AccessCheck{fetch: func(ctx context.Context) (SyncAccess, error) {
		return fetchAccess(ctx, client, url, token)
	}}
}

func fetchAccess(ctx context.Context, client *http.Client, url string, token func() (string, error)) (SyncAccess, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return SyncAccess{}, err
	}
	value, err := token()
	if err != nil {
		return SyncAccess{}, err
	}
	if value != "" {
		request.Header.Set("Authorization", "Bearer "+value)
	}
	response, err := client.Do(request)
	if err != nil {
		return SyncAccess{}, err
	}
	// defer runs when this function returns, on every path below, so the
	// connection is always released back to the client's pool.
	defer response.Body.Close()

	// A server without the preflight (an older deploy) still enforces on push.
	if response.StatusCode == http.StatusNotFound {
		return SyncAccess{Checked: true, Allowed: true}, nil
	}
	if response.StatusCode != http.StatusOK {
		return SyncAccess{}, fmt.Errorf("store: sync access check: HTTP %d", response.StatusCode)
	}
	// An anonymous struct: a one-off type for decoding, with no name needed.
	// *string tells "null" (nil) apart from a missing or empty reason.
	var body struct {
		Allowed bool         `json:"allowed"`
		Reason  *string      `json:"reason"`
		Resumes *ResumeUsage `json:"resumes"`
	}
	if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
		// %w wraps err, so callers can still match it with errors.Is / errors.As.
		return SyncAccess{}, fmt.Errorf("store: sync access check: %w", err)
	}
	if body.Allowed {
		return SyncAccess{Checked: true, Allowed: true, Resumes: body.Resumes}, nil
	}
	reason := "PREMIUM_REQUIRED"
	if body.Reason != nil {
		// The "comma ok" lookup: ok is false when the key is not in the map.
		if _, ok := accessMessages[*body.Reason]; ok {
			reason = *body.Reason
		}
	}
	return SyncAccess{Checked: true, Reason: reason, Message: accessMessages[reason]}, nil
}

// snapshot is the last answer, without asking the server.
func (a *AccessCheck) snapshot() SyncAccess {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.last
}

// reset forgets the cached answer, so "Sync now" right after an upgrade asks again.
func (a *AccessCheck) reset() {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.until = time.Time{} // the zero Time is in the past, so the cache is stale
}

// check returns the cached answer, or asks the server once it has expired.
// Two callers that both find it stale may both ask; the answers agree, so
// the extra request is cheaper than holding the lock across the network.
func (a *AccessCheck) check(ctx context.Context) (SyncAccess, error) {
	a.mu.Lock()
	cached, fresh := a.last, time.Now().Before(a.until)
	a.mu.Unlock()
	if fresh {
		return cached, nil
	}

	access, err := a.fetch(ctx) // no lock held here: see the mu comment
	if err != nil {
		return SyncAccess{}, err // errors are not cached: the next run asks again
	}
	a.mu.Lock()
	a.last = access
	// Truncate rounds down to a multiple of syncSlot counted from Go's zero
	// time, which lands on :00/:15/:30/:45 UTC, the same slots the engine uses.
	a.until = time.Now().Truncate(syncSlot).Add(syncSlot)
	a.mu.Unlock()
	return access, nil
}

// SetSyncAccess gives the store the preflight for the official server. A
// package function, not a method, so Wails does not bind it. Without one the
// store syncs whenever the sign-in gate is open.
func SetSyncAccess(s *Service, check *AccessCheck) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.access = check
}

// usesAccessCheck reports the preflight to consult, or nil when none applies:
// none was set, or a custom server is in use (its own rules, not Cravfted's).
func (s *Service) usesAccessCheck() *AccessCheck {
	s.mu.Lock()
	check := s.access
	s.mu.Unlock()
	if check == nil {
		return nil
	}
	if s.target != nil {
		if custom, _ := s.target.mode(); custom {
			return nil
		}
	}
	return check
}

// mayRun is the auto-sync loop's IsOnline: the sign-in gate, then the
// preflight. A refusal or a failed check skips this slot's run without
// sending anything; the engine tries again on the next slot.
func (s *Service) mayRun() bool {
	if !s.gateOpen() {
		return false
	}
	check := s.usesAccessCheck()
	if check == nil {
		return true
	}
	access, err := check.check(context.Background())
	if err != nil {
		if s.log != nil {
			s.log.Warn("store: sync access check failed", "error", err)
		}
		return false
	}
	return access.Allowed
}

// refusal asks again (ignoring the cache) and returns why sync is refused,
// or "" when it may run or no preflight applies. Used by SyncNow.
func (s *Service) refusal() string {
	check := s.usesAccessCheck()
	if check == nil {
		return ""
	}
	check.reset()
	access, err := check.check(context.Background())
	if err != nil {
		return "" // let the sync itself report the network problem
	}
	if access.Allowed {
		return ""
	}
	return access.Message
}
