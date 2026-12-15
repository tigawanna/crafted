package auth

import (
	"context"
	"errors"
	"fmt"
	"time"
)

// signInTimeout bounds how long a browser sign-in may stay open.
const signInTimeout = 5 * time.Minute

// attempt is one in-flight browser sign-in.
type attempt struct {
	pkce     pkce
	redirect string
	loopback *loopback
	cancel   context.CancelFunc
}

func (s *Service) startSignIn(useLoopback bool) error {
	p, err := newPKCE()
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), signInTimeout)
	next := &attempt{pkce: p, redirect: s.cfg.DeepLinkRedirect(), cancel: cancel}
	if useLoopback {
		listener, err := startLoopback()
		if err != nil {
			cancel()
			return err
		}
		next.loopback = listener
		next.redirect = listener.redirect
	}

	s.mu.Lock()
	s.clearPendingLocked()
	s.pending = next
	s.lastError = ""
	info := s.infoLocked()
	s.mu.Unlock()
	s.emit(info)

	mode := "deeplink"
	if next.loopback != nil {
		mode = "loopback"
	}
	s.log.Info("sign-in started", "mode", mode, "redirect", next.redirect)

	go s.expire(ctx, next)
	if next.loopback != nil {
		go s.awaitLoopback(ctx, next)
	}
	if err := s.openURL(signInURL(s.cfg.WebBaseURL, p, next.redirect)); err != nil {
		s.fail(next, err)
		return err
	}
	return nil
}

// HandleDeepLink passes a cravfted://auth/callback URL from the OS (via
// ApplicationLaunchedWithUrl or a second instance's arguments) to s. It is a
// function, not a method, so Wails does not expose it to the WebView.
func HandleDeepLink(s *Service, raw string) {
	s.handleDeepLink(raw)
}

func (s *Service) handleDeepLink(raw string) {
	s.mu.Lock()
	current := s.pending
	s.mu.Unlock()
	if current == nil || current.loopback != nil {
		s.log.Warn("deep link ignored: no deep-link sign-in pending")
		return
	}
	result, err := parseCallback(raw, current.redirect)
	if err != nil {
		s.log.Warn("deep link ignored", "error", err)
		return
	}
	s.log.Info("deep link callback received")
	go s.complete(current, result)
}

func (s *Service) awaitLoopback(ctx context.Context, a *attempt) {
	result, err := a.loopback.Wait(ctx)
	if err != nil {
		return
	}
	s.log.Info("loopback callback received")
	s.complete(a, result)
}

// complete checks state, redeems the code at Nest, and opens a Firebase session.
func (s *Service) complete(a *attempt, result callbackResult) {
	if !sameState(a.pkce.State, result.State) {
		s.fail(a, ErrSignInExpired)
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	customToken, err := s.handoff.Redeem(ctx, result.Code, a.pkce.Verifier, a.redirect)
	if err != nil {
		s.fail(a, fmt.Errorf("redeem code at Nest: %w", err))
		return
	}
	session, err := s.firebase.SignInWithCustomToken(ctx, customToken)
	if err != nil {
		s.fail(a, fmt.Errorf("firebase sign-in: %w", err))
		return
	}

	s.mu.Lock()
	if s.pending != a {
		s.mu.Unlock()
		return // Superseded or cancelled while redeeming: persist nothing.
	}
	s.clearPendingLocked()
	s.session = &session
	s.status = StatusAuthenticated
	s.mu.Unlock()
	// The keychain store falls back to memory instead of failing.
	_ = s.store.Save(session.RefreshToken)
	s.log.Info("signed in", "uid", session.UID, "persistent", s.store.Persistent())
	s.emit(s.Session())
	s.onSignedIn()
}

func (s *Service) expire(ctx context.Context, a *attempt) {
	<-ctx.Done()
	if errors.Is(ctx.Err(), context.DeadlineExceeded) {
		s.fail(a, ErrSignInExpired)
	}
}

// fail ends attempt a if it is still the pending one.
func (s *Service) fail(a *attempt, err error) {
	s.mu.Lock()
	if s.pending != a {
		s.mu.Unlock()
		return
	}
	s.clearPendingLocked()
	s.lastError = userMessage(err)
	info := s.infoLocked()
	s.mu.Unlock()
	s.log.Error("sign-in failed", "error", err)
	s.emit(info)
}

// userMessage is the short text the UI shows; the log has the full error.
func userMessage(err error) string {
	var status *httpError
	switch {
	case errors.Is(err, ErrSignInExpired):
		return ErrSignInExpired.Error()
	case errors.As(err, &status) && status.Status >= 500:
		return "The server could not finish sign-in. Try again later (details in the app log)."
	default:
		return "Sign-in failed (details in the app log)."
	}
}

func (s *Service) clearPendingLocked() {
	if s.pending == nil {
		return
	}
	s.pending.cancel()
	if s.pending.loopback != nil {
		s.pending.loopback.Close()
	}
	s.pending = nil
}
