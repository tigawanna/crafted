package auth

import (
	"context"
	"errors"
	"net/url"
)

// ErrSignInExpired covers every redeem failure Nest reports as INVALID_GRANT
// (expired, reused, wrong verifier, wrong redirect). Restart the flow.
var ErrSignInExpired = errors.New("sign-in expired, try again")

// handoffClient calls the Nest desktop handoff. Same paths behind API Gateway
// and on Nest directly; the token route is public in both.
type handoffClient struct {
	http    *jsonClient
	apiBase string
}

// signInURL is the web page that mints the code for a signed-in browser.
func signInURL(webBase string, p pkce, redirectURI string) string {
	query := url.Values{
		"codeChallenge": {p.Challenge},
		"state":         {p.State},
		"redirectUri":   {redirectURI},
	}
	return webBase + "/auth/desktop?" + query.Encode()
}

// Redeem swaps the single-use code for a Firebase custom token.
func (h *handoffClient) Redeem(ctx context.Context, code, verifier, redirectURI string) (string, error) {
	var out struct {
		CustomToken string `json:"customToken"`
	}
	body := map[string]string{"code": code, "codeVerifier": verifier, "redirectUri": redirectURI}
	err := h.http.postJSON(ctx, h.apiBase+"/api/auth/desktop/token", body, &out)
	var status *httpError
	if errors.As(err, &status) && status.Status == 400 {
		return "", ErrSignInExpired
	}
	if err != nil {
		return "", err
	}
	if out.CustomToken == "" {
		return "", errors.New("handoff returned no custom token")
	}
	return out.CustomToken, nil
}
