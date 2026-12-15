package auth

import (
	"context"
	"fmt"
	"net/url"
	"strconv"
	"time"
)

// firebaseSession is what a custom-token sign-in or a refresh returns.
type firebaseSession struct {
	UID          string
	IDToken      string
	RefreshToken string
	ExpiresAt    time.Time
}

// firebaseClient talks to Firebase Auth REST (or the emulator) directly, so
// the refresh token stays in Go and never enters the WebView.
type firebaseClient struct {
	http   *jsonClient
	apiKey string
	// Bases differ only in emulator mode, which prefixes the Google host.
	identityBase string
	tokenBase    string
}

func newFirebaseClient(cfg Config, http *jsonClient) *firebaseClient {
	identity := "https://identitytoolkit.googleapis.com"
	token := "https://securetoken.googleapis.com"
	if cfg.EmulatorHost != "" {
		identity = "http://" + cfg.EmulatorHost + "/identitytoolkit.googleapis.com"
		token = "http://" + cfg.EmulatorHost + "/securetoken.googleapis.com"
	}
	return &firebaseClient{http: http, apiKey: cfg.FirebaseAPIKey, identityBase: identity, tokenBase: token}
}

// SignInWithCustomToken exchanges a Nest-minted custom token for a session.
func (f *firebaseClient) SignInWithCustomToken(ctx context.Context, customToken string) (firebaseSession, error) {
	var out struct {
		IDToken      string `json:"idToken"`
		RefreshToken string `json:"refreshToken"`
		ExpiresIn    string `json:"expiresIn"`
	}
	endpoint := f.identityBase + "/v1/accounts:signInWithCustomToken?key=" + url.QueryEscape(f.apiKey)
	body := map[string]any{"token": customToken, "returnSecureToken": true}
	if err := f.http.postJSON(ctx, endpoint, body, &out); err != nil {
		return firebaseSession{}, fmt.Errorf("firebase custom token sign-in: %w", err)
	}
	uid, err := uidFromIDToken(out.IDToken)
	if err != nil {
		return firebaseSession{}, err
	}
	return firebaseSession{
		UID:          uid,
		IDToken:      out.IDToken,
		RefreshToken: out.RefreshToken,
		ExpiresAt:    expiry(out.ExpiresIn),
	}, nil
}

// Refresh trades a refresh token for a fresh ID token. Firebase may rotate
// the refresh token; callers must persist the returned one.
func (f *firebaseClient) Refresh(ctx context.Context, refreshToken string) (firebaseSession, error) {
	var out struct {
		IDToken      string `json:"id_token"`
		RefreshToken string `json:"refresh_token"`
		ExpiresIn    string `json:"expires_in"`
		UserID       string `json:"user_id"`
	}
	endpoint := f.tokenBase + "/v1/token?key=" + url.QueryEscape(f.apiKey)
	form := url.Values{"grant_type": {"refresh_token"}, "refresh_token": {refreshToken}}
	if err := f.http.postForm(ctx, endpoint, form, &out); err != nil {
		return firebaseSession{}, fmt.Errorf("firebase token refresh: %w", err)
	}
	return firebaseSession{
		UID:          out.UserID,
		IDToken:      out.IDToken,
		RefreshToken: out.RefreshToken,
		ExpiresAt:    expiry(out.ExpiresIn),
	}, nil
}

// expiry leaves a minute of slack so a token is never sent at the edge.
func expiry(expiresIn string) time.Time {
	seconds, err := strconv.Atoi(expiresIn)
	if err != nil || seconds <= 0 {
		seconds = 3600
	}
	return time.Now().Add(time.Duration(seconds)*time.Second - time.Minute)
}
