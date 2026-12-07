package auth

import (
	"context"
	"errors"
	"time"
)

// restore turns a keychain refresh token back into a session at startup.
func (s *Service) restore(ctx context.Context) {
	token, err := s.store.Load()
	if err != nil {
		s.log.Warn("keychain read failed", "error", err)
	}
	if err != nil || token == "" {
		s.setSignedOut("")
		return
	}
	refreshCtx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	session, err := s.firebase.Refresh(refreshCtx, token)
	if err != nil {
		if isRevoked(err) {
			s.log.Warn("saved session revoked", "error", err)
			_ = s.store.Delete()
			s.setSignedOut("Your session ended. Sign in again.")
			return
		}
		s.log.Warn("session restore deferred (offline?)", "error", err)
		// Offline or Firebase unreachable: keep the token, retry on next use.
		s.mu.Lock()
		s.status = StatusAuthenticated
		s.session = &firebaseSession{RefreshToken: token}
		info := s.infoLocked()
		s.mu.Unlock()
		s.emit(info)
		return
	}
	s.log.Info("session restored", "uid", session.UID)
	s.adopt(session)
}

// idToken returns a cached ID token or refreshes it.
func (s *Service) idToken(ctx context.Context, force bool) (string, error) {
	s.refreshMu.Lock()
	defer s.refreshMu.Unlock()

	s.mu.Lock()
	current := s.session
	s.mu.Unlock()
	if current == nil || current.RefreshToken == "" {
		return "", nil
	}
	if !force && current.IDToken != "" && time.Now().Before(current.ExpiresAt) {
		return current.IDToken, nil
	}

	session, err := s.firebase.Refresh(ctx, current.RefreshToken)
	if err != nil {
		if isRevoked(err) {
			s.log.Warn("refresh token revoked", "error", err)
			_ = s.store.Delete()
			s.setSignedOut("Your session ended. Sign in again.")
			return "", nil
		}
		s.log.Error("token refresh failed", "error", err)
		return "", err
	}
	s.adopt(session)
	return session.IDToken, nil
}

// adopt stores a refreshed session, persisting a rotated refresh token.
func (s *Service) adopt(session firebaseSession) {
	_ = s.store.Save(session.RefreshToken)
	s.mu.Lock()
	changed := s.status != StatusAuthenticated || s.session == nil || s.session.IDToken == ""
	s.session = &session
	s.status = StatusAuthenticated
	info := s.infoLocked()
	s.mu.Unlock()
	if changed {
		s.emit(info)
	}
}

func (s *Service) setSignedOut(message string) {
	s.mu.Lock()
	s.session = nil
	s.status = StatusUnauthenticated
	s.lastError = message
	info := s.infoLocked()
	s.mu.Unlock()
	s.emit(info)
}

// isRevoked reports refresh failures that mean "sign in again" rather than
// "try later": Firebase answers 400 for expired, revoked, or disabled users.
func isRevoked(err error) bool {
	var status *httpError
	return errors.As(err, &status) && status.Status == 400
}
