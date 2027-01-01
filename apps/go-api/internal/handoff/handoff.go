// Package handoff signs the desktop app in through the browser.
//
// The desktop app makes up a secret (the verifier) and opens the web app with
// only its hash (the challenge). The signed-in web app gets a one-time code
// from Create and sends the browser back to the desktop app with it. The
// desktop app trades the code and the verifier for a Firebase token in Redeem.
// Another program that sees the code go by cannot use it: it does not have the
// verifier. This is PKCE, RFC 7636.
package handoff

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"regexp"
	"strconv"
	"time"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
)

// lifetime is how long a code can be used. The browser hands it over at once.
const lifetime = time.Minute

var (
	challengeShape = regexp.MustCompile(`^[A-Za-z0-9_-]{43}$`) // also the shape of a code
	verifierShape  = regexp.MustCompile(`^[A-Za-z0-9._~-]{43,128}$`)
	loopbackShape  = regexp.MustCompile(`^http://(?:127\.0\.0\.1|\[::1\]):([1-9][0-9]{0,4})/auth/callback$`)

	cols = models.DesktopAuthCodeCols
)

// Signer makes the Firebase token; *firebase.Admin is one.
type Signer interface {
	CustomToken(ctx context.Context, uid string) (string, error)
}

// Service creates and redeems codes.
type Service struct {
	DB     *dbx.DB
	Signer Signer
	// Production refuses the address that unpackaged desktop builds use.
	Production bool
}

// Code is the answer to Create.
type Code struct {
	Code      string    `json:"code"`
	ExpiresAt time.Time `json:"expiresAt"`
}

// Create makes a one-time code for a signed-in user.
func (s Service) Create(ctx context.Context, userID, challenge, redirect string) (Code, error) {
	if !challengeShape.MatchString(challenge) {
		return Code{}, problem.BadRequest("codeChallenge is not an S256 challenge")
	}
	if !s.allowed(redirect) {
		return Code{}, &problem.Error{
			Status: http.StatusBadRequest, Code: "REDIRECT_NOT_ALLOWED",
			Message: "Redirect URI is not an allowed desktop callback",
		}
	}
	secret := make([]byte, 32)
	rand.Read(secret) // never fails: since Go 1.24 it stops the program instead
	code := Code{Code: base64.RawURLEncoding.EncodeToString(secret), ExpiresAt: time.Now().Add(lifetime)}
	db := s.DB.WithContext(ctx)
	err := db.TransactionalContext(ctx, nil, func(tx *dbx.Tx) error {
		// Clear out this user's abandoned codes, so the table stays small.
		_, err := tx.Delete(models.DesktopAuthCode{}.TableName(), dbx.And(
			dbx.HashExp{cols.UserID: userID}, dbx.NewExp(cols.ExpiresAt+" < now()"))).Execute()
		if err != nil {
			return err
		}
		_, err = tx.Insert(models.DesktopAuthCode{}.TableName(), dbx.Params{
			cols.CodeHash: hash(code.Code), cols.UserID: userID, cols.CodeChallenge: challenge,
			cols.RedirectURI: redirect, cols.ExpiresAt: code.ExpiresAt,
		}).Execute()
		return err
	})
	if err != nil {
		return Code{}, fmt.Errorf("store desktop code: %w", err)
	}
	return code, nil
}

// allowed limits where the browser may be sent: the desktop app's own address,
// or a port on this same computer. Anything else could carry a code away.
func (s Service) allowed(redirect string) bool {
	if redirect == "cravfted://auth/callback" || (!s.Production && redirect == "cravfted-dev://auth/callback") {
		return true
	}
	match := loopbackShape.FindStringSubmatch(redirect)
	if match == nil {
		return false
	}
	port, err := strconv.Atoi(match[1])
	// 80 is refused because browsers drop it from the address.
	return err == nil && port <= 65535 && port != 80
}

// hash is what the table stores, so that reading it is not enough to sign in.
func hash(code string) string {
	sum := sha256.Sum256([]byte(code)) // an array [32]byte; sum[:] makes it a slice
	return hex.EncodeToString(sum[:])
}

// invalid is the answer to every failed attempt. Saying which check failed
// would help someone who is guessing.
func invalid() error {
	return &problem.Error{
		Status: http.StatusBadRequest, Code: "INVALID_GRANT", Message: "Desktop sign-in code is invalid or expired",
	}
}

// Redeem trades a code and its verifier for a Firebase custom token. The code
// is used up by any attempt, right or wrong.
func (s Service) Redeem(ctx context.Context, code, verifier, redirect string) (string, error) {
	if !challengeShape.MatchString(code) || !verifierShape.MatchString(verifier) {
		return "", invalid()
	}
	db := s.DB.WithContext(ctx)
	var stored models.DesktopAuthCode
	// One statement deletes and returns the row, so of two attempts at the same
	// moment only one gets it.
	err := db.NewQuery(`DELETE FROM desktop_auth_code WHERE code_hash = {:hash} RETURNING *`).
		Bind(dbx.Params{"hash": hash(code)}).One(&stored)
	if errors.Is(err, sql.ErrNoRows) {
		return "", invalid()
	}
	if err != nil {
		return "", fmt.Errorf("take desktop code: %w", err)
	}
	sum := sha256.Sum256([]byte(verifier))
	challenge := base64.RawURLEncoding.EncodeToString(sum[:])
	// A constant-time comparison takes equally long wherever the first
	// difference is, so timing it reveals nothing.
	matches := subtle.ConstantTimeCompare([]byte(challenge), []byte(stored.CodeChallenge)) == 1
	if !matches || stored.RedirectURI != redirect || !time.Now().Before(stored.ExpiresAt) {
		return "", invalid()
	}

	var owner struct {
		UID    string `db:"subject"`
		Banned *bool  `db:"banned"`
	}
	user, identity := models.UserCols, models.AuthIdentityCols
	err = db.Select("i."+identity.Subject, "u."+user.Banned).
		From(models.User{}.TableName()+" u").
		InnerJoin(models.AuthIdentity{}.TableName()+" i", dbx.NewExp("i."+identity.UserID+" = u."+user.ID)).
		Where(dbx.HashExp{"u." + user.ID: stored.UserID, "i." + identity.Provider: "firebase"}).
		One(&owner)
	if errors.Is(err, sql.ErrNoRows) {
		return "", invalid()
	}
	if err != nil {
		return "", fmt.Errorf("find desktop code's user: %w", err)
	}
	if owner.Banned != nil && *owner.Banned {
		return "", problem.Forbidden("Account is banned", "")
	}
	token, err := s.Signer.CustomToken(ctx, owner.UID)
	if err != nil {
		slog.ErrorContext(ctx, "desktop sign-in could not sign a token", "error", err)
		return "", &problem.Error{
			Status: http.StatusServiceUnavailable, Code: "CUSTOM_TOKEN_UNAVAILABLE",
			Message: "Desktop sign-in is not available on this server right now",
		}
	}
	return token, nil
}
