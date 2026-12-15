package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
)

// pkce is one sign-in attempt's secrets. The verifier never leaves this
// process except in the final token request to Nest.
type pkce struct {
	Verifier  string
	Challenge string
	State     string
}

func newPKCE() (pkce, error) {
	verifier, err := randomURLSafe(32) // 43 chars, RFC 7636 minimum.
	if err != nil {
		return pkce{}, err
	}
	state, err := randomURLSafe(24) // 32 chars.
	if err != nil {
		return pkce{}, err
	}
	return pkce{Verifier: verifier, Challenge: s256(verifier), State: state}, nil
}

// s256 is base64url(SHA-256(verifier)) without padding.
func s256(verifier string) string {
	sum := sha256.Sum256([]byte(verifier))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

func sameState(expected, actual string) bool {
	return expected != "" && subtle.ConstantTimeCompare([]byte(expected), []byte(actual)) == 1
}

func randomURLSafe(bytes int) (string, error) {
	buf := make([]byte, bytes)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}
