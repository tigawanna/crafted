package auth

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

// GoogleKeysURL serves the keys that sign Google service-account ID tokens.
const GoogleKeysURL = "https://www.googleapis.com/oauth2/v3/certs"

const userinfoHeader = "X-Apigateway-Api-Userinfo"

// Gateway trusts API Gateway to have checked the user's Firebase token. The
// gateway replaces Authorization with its own Google token and forwards the
// user's claims in a separate header. That header is plain text anyone could
// write, so it counts only once the gateway's token has been verified.
type Gateway struct {
	ProjectID      string
	Audience       string
	ServiceAccount string
	Keys           *KeySet
}

type gatewayClaims struct {
	jwt.RegisteredClaims
	Email         string `json:"email"`
	EmailVerified bool   `json:"email_verified"`
}

// Authenticate verifies the gateway first, then reads the user it vouches for.
func (g Gateway) Authenticate(ctx context.Context, header http.Header) (Identity, error) {
	identity, err := g.authenticate(ctx, header)
	if err != nil {
		return Identity{}, fmt.Errorf("%w: %w", ErrUnauthenticated, err)
	}
	return identity, nil
}

func (g Gateway) authenticate(ctx context.Context, header http.Header) (Identity, error) {
	token, ok := bearerToken(header)
	if !ok {
		return Identity{}, errors.New("no gateway token")
	}
	var gateway gatewayClaims
	if err := g.Keys.verify(ctx, token, g.Audience, &gateway); err != nil {
		return Identity{}, fmt.Errorf("gateway token: %w", err)
	}
	if gateway.Issuer != "https://accounts.google.com" && gateway.Issuer != "accounts.google.com" {
		return Identity{}, errors.New("unexpected gateway token issuer")
	}
	if gateway.Email != g.ServiceAccount || !gateway.EmailVerified {
		return Identity{}, errors.New("token is not from the gateway")
	}

	// base64url, with or without the trailing "=" padding.
	raw, err := base64.RawURLEncoding.DecodeString(strings.TrimRight(header.Get(userinfoHeader), "="))
	if err != nil {
		return Identity{}, errors.New("unreadable gateway user info")
	}
	var user userClaims
	if err := json.Unmarshal(raw, &user); err != nil {
		return Identity{}, errors.New("unreadable gateway user info")
	}
	if len(user.Audience) != 1 || user.Audience[0] != g.ProjectID {
		return Identity{}, errors.New("unexpected user token audience")
	}
	if user.ExpiresAt == nil || !user.ExpiresAt.After(time.Now()) {
		return Identity{}, errors.New("user token has expired")
	}
	return user.identity(g.ProjectID)
}
