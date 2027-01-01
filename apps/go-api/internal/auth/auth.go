// Package auth works out who sent a request. It answers "which Firebase user
// is this?"; what that user may do is decided from Postgres (package account).
package auth

import (
	"context"
	"errors"
	"net/http"
	"strings"
)

// Identity is the signed-in Firebase user, taken from a verified token.
type Identity struct {
	UID           string
	Email         string
	Name          string
	EmailVerified bool
}

// ErrUnauthenticated means the request carries no identity we can trust. The
// reason is wrapped for the log; callers only ever see "Unauthorized".
var ErrUnauthenticated = errors.New("unauthenticated")

// Authenticator is implemented by Gateway (production) and Firebase (local).
// Go interfaces are implicit: neither type mentions this one, they just have
// the method. Tests use a third, fake one.
type Authenticator interface {
	Authenticate(ctx context.Context, header http.Header) (Identity, error)
}

// RemoveIdentity deletes the headers an identity is read from. Public routes use
// it: nobody has checked those headers there.
func RemoveIdentity(header http.Header) {
	header.Del("Authorization")
	header.Del(userinfoHeader)
}

func bearerToken(header http.Header) (string, bool) {
	// Cut splits at the first space; ok is false when there is none.
	scheme, token, ok := strings.Cut(header.Get("Authorization"), " ")
	token = strings.TrimSpace(token)
	return token, ok && strings.EqualFold(scheme, "Bearer") && token != ""
}
