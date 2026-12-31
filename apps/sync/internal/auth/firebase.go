package auth

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/golang-jwt/jwt/v5"
)

// FirebaseKeysURL serves the keys that sign Firebase ID tokens.
const FirebaseKeysURL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"

func firebaseIssuer(projectID string) string {
	return "https://securetoken.google.com/" + projectID
}

// userClaims are the fields we read from a Firebase ID token. The embedded
// RegisteredClaims (a field with no name) adds the standard iss, aud, sub and
// exp, and its methods, which is what makes this type a jwt.Claims.
type userClaims struct {
	jwt.RegisteredClaims
	Email         string `json:"email"`
	EmailVerified bool   `json:"email_verified"`
	Name          string `json:"name"`
}

func (c userClaims) identity(projectID string) (Identity, error) {
	if c.Issuer != firebaseIssuer(projectID) {
		return Identity{}, errors.New("unexpected user token issuer")
	}
	if c.Subject == "" {
		return Identity{}, errors.New("user token has no subject")
	}
	return Identity{UID: c.Subject, Email: c.Email, Name: c.Name, EmailVerified: c.EmailVerified}, nil
}

// Firebase checks the user's own ID token. Used when a client talks to this
// server directly, which only happens in local development.
type Firebase struct {
	ProjectID string
	Keys      *KeySet
	// Emulator accepts the Auth Emulator's unsigned tokens. config.Load
	// refuses that setting in production.
	Emulator bool
}

// Authenticate reads "Authorization: Bearer <Firebase ID token>".
func (f Firebase) Authenticate(ctx context.Context, header http.Header) (Identity, error) {
	token, ok := bearerToken(header)
	if !ok {
		return Identity{}, fmt.Errorf("%w: no bearer token", ErrUnauthenticated)
	}
	var claims userClaims // the zero value: every field empty until filled
	var err error
	if f.Emulator {
		_, err = jwt.ParseWithClaims(token, &claims, func(*jwt.Token) (any, error) {
			return jwt.UnsafeAllowNoneSignatureType, nil
		}, jwt.WithValidMethods([]string{"none"}), jwt.WithAudience(f.ProjectID), jwt.WithExpirationRequired())
	} else {
		err = f.Keys.verify(ctx, token, f.ProjectID, &claims)
	}
	if err != nil {
		return Identity{}, fmt.Errorf("%w: %w", ErrUnauthenticated, err)
	}
	identity, err := claims.identity(f.ProjectID)
	if err != nil {
		return Identity{}, fmt.Errorf("%w: %w", ErrUnauthenticated, err)
	}
	return identity, nil
}
