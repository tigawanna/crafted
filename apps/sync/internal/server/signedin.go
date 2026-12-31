package server

import (
	"errors"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/tigawanna/crafted/apps/sync/internal/account"
	"github.com/tigawanna/crafted/apps/sync/internal/auth"
)

// userHandler is a handler that also receives the caller's account.
type userHandler func(w http.ResponseWriter, r *http.Request, user account.Account)

// signedIn wraps a userHandler: it identifies the caller, applies the rate
// limit, loads the account and refuses banned ones. It returns a closure, a
// function that keeps using s and next after signedIn itself has returned.
//
// own is the route's own budget, or nil when it only has the shared one.
func (s *Server) signedIn(own *limiter, next userHandler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		identity, err := s.auth.Authenticate(r.Context(), r.Header)
		if err != nil {
			slog.InfoContext(r.Context(), "request not authenticated", "error", err)
			writeError(w, http.StatusUnauthorized, "Unauthorized", "")
			return
		}
		// Before any database work, so a runaway client costs no queries.
		if wait, ok := s.limiter.allow(identity.UID); !ok {
			tooManyRequests(w, wait)
			return
		}
		if own != nil {
			if wait, ok := own.allow(identity.UID); !ok {
				tooManyRequests(w, wait)
				return
			}
		}
		user, err := s.accounts.Resolve(r.Context(), identity)
		switch {
		case errors.Is(err, account.ErrEmailRequired):
			writeError(w, http.StatusForbidden, "An email address is required to create an application account", "EMAIL_REQUIRED")
			return
		case errors.Is(err, account.ErrLinkRequired):
			writeError(w, http.StatusForbidden, "This Firebase account must be linked to the existing application account", "IDENTITY_LINK_REQUIRED")
			return
		case err != nil:
			serverError(w, r, err)
			return
		case user.IsBanned():
			writeError(w, http.StatusForbidden, "Account is banned", "")
			return
		}
		next(w, r, user)
	}
}

func tooManyRequests(w http.ResponseWriter, retryAfter int) {
	w.Header().Set("Retry-After", strconv.Itoa(retryAfter))
	writeError(w, http.StatusTooManyRequests, "Too many requests", "")
}

// Compile-time check that both authenticators satisfy the interface: the
// values are thrown away, but a missing method would stop the build here.
var (
	_ auth.Authenticator = auth.Gateway{}
	_ auth.Authenticator = auth.Firebase{}
)
