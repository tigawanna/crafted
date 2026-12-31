package auth

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"errors"
	"math/big"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const (
	project  = "test-project"
	audience = "https://sync.test"
	caller   = "gateway@test.iam"
)

// signer stands in for Google: it signs tokens and serves the matching keys.
type signer struct {
	key       *rsa.PrivateKey
	url       string
	downloads atomic.Int32 // a counter several goroutines may change safely
}

func newSigner(t *testing.T) *signer {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	s := &signer{key: key}
	encode := base64.RawURLEncoding.EncodeToString
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		s.downloads.Add(1)
		json.NewEncoder(w).Encode(map[string]any{"keys": []map[string]string{{
			"kid": "k1", "n": encode(key.N.Bytes()), "e": encode(big.NewInt(int64(key.E)).Bytes()),
		}}})
	}))
	t.Cleanup(server.Close)
	s.url = server.URL
	return s
}

func (s *signer) sign(t *testing.T, claims jwt.MapClaims) string {
	t.Helper()
	token := jwt.NewWithClaims(jwt.SigningMethodRS256, claims)
	token.Header["kid"] = "k1"
	signed, err := token.SignedString(s.key)
	if err != nil {
		t.Fatal(err)
	}
	return signed
}

func userToken() jwt.MapClaims {
	return jwt.MapClaims{
		"iss": firebaseIssuer(project), "aud": project, "sub": "uid-1", "exp": time.Now().Add(time.Hour).Unix(),
		"email": "ann@example.test", "email_verified": true, "name": "Ann",
	}
}

func gatewayToken() jwt.MapClaims {
	return jwt.MapClaims{
		"iss": "https://accounts.google.com", "aud": audience, "sub": "1", "exp": time.Now().Add(time.Hour).Unix(),
		"email": caller, "email_verified": true,
	}
}

func with(claims jwt.MapClaims, name string, value any) jwt.MapClaims {
	claims[name] = value
	return claims
}

func check(t *testing.T, a Authenticator, header http.Header, allowed bool) {
	t.Helper()
	identity, err := a.Authenticate(context.Background(), header)
	if allowed {
		if err != nil || identity != (Identity{UID: "uid-1", Email: "ann@example.test", Name: "Ann", EmailVerified: true}) {
			t.Fatalf("got %+v, %v", identity, err)
		}
		return
	}
	if !errors.Is(err, ErrUnauthenticated) || identity != (Identity{}) {
		t.Fatalf("accepted a request it should refuse: %+v, %v", identity, err)
	}
}

func TestGateway(t *testing.T) {
	google, stranger := newSigner(t), newSigner(t)
	gateway := Gateway{ProjectID: project, Audience: audience, ServiceAccount: caller, Keys: NewKeySet(google.url)}
	past := time.Now().Add(-time.Hour).Unix()

	for _, test := range []struct {
		name    string
		token   string
		user    jwt.MapClaims
		allowed bool
	}{
		{"a real gateway call", google.sign(t, gatewayToken()), userToken(), true},
		{"user info with no gateway token", "", userToken(), false},
		{"signed by someone else", stranger.sign(t, gatewayToken()), userToken(), false},
		{"another service account", google.sign(t, with(gatewayToken(), "email", "other@test.iam")), userToken(), false},
		{"unverified service account email", google.sign(t, with(gatewayToken(), "email_verified", false)), userToken(), false},
		{"token meant for another service", google.sign(t, with(gatewayToken(), "aud", "https://other")), userToken(), false},
		{"another issuer", google.sign(t, with(gatewayToken(), "iss", "https://evil.test")), userToken(), false},
		{"expired gateway token", google.sign(t, with(gatewayToken(), "exp", past)), userToken(), false},
		{"expired user", google.sign(t, gatewayToken()), with(userToken(), "exp", past), false},
		{"user of another project", google.sign(t, gatewayToken()), with(userToken(), "aud", "other"), false},
		{"user from another issuer", google.sign(t, gatewayToken()), with(userToken(), "iss", "https://evil.test"), false},
		{"user without a subject", google.sign(t, gatewayToken()), with(userToken(), "sub", ""), false},
		{"no user info", google.sign(t, gatewayToken()), nil, false},
	} {
		t.Run(test.name, func(t *testing.T) {
			header := http.Header{}
			if test.token != "" {
				header.Set("Authorization", "Bearer "+test.token)
			}
			if test.user != nil {
				raw, _ := json.Marshal(test.user)
				header.Set(userinfoHeader, base64.URLEncoding.EncodeToString(raw)) // padded, as the gateway may send
			}
			check(t, gateway, header, test.allowed)
		})
	}
}

func TestFirebase(t *testing.T) {
	google, stranger := newSigner(t), newSigner(t)
	real := Firebase{ProjectID: project, Keys: NewKeySet(google.url)}
	emulator := Firebase{ProjectID: project, Emulator: true}
	unsigned, err := jwt.NewWithClaims(jwt.SigningMethodNone, userToken()).SignedString(jwt.UnsafeAllowNoneSignatureType)
	if err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		name    string
		auth    Firebase
		token   string
		allowed bool
	}{
		{"a real token", real, google.sign(t, userToken()), true},
		{"signed by someone else", real, stranger.sign(t, userToken()), false},
		{"unsigned", real, unsigned, false},
		{"another project", real, google.sign(t, with(userToken(), "aud", "other")), false},
		{"no expiry", real, google.sign(t, with(userToken(), "exp", nil)), false},
		{"unsigned, against the emulator", emulator, unsigned, true},
	} {
		t.Run(test.name, func(t *testing.T) {
			check(t, test.auth, http.Header{"Authorization": {"Bearer " + test.token}}, test.allowed)
		})
	}
	check(t, real, http.Header{}, false)
}

func TestKeysAreDownloadedOnce(t *testing.T) {
	google := newSigner(t)
	keys := NewKeySet(google.url)
	for range 5 {
		if _, err := keys.find(context.Background(), "k1"); err != nil {
			t.Fatal(err)
		}
		if _, err := keys.find(context.Background(), "made-up"); err == nil {
			t.Fatal("found a key that does not exist")
		}
	}
	if got := google.downloads.Load(); got != 1 {
		t.Fatalf("%d downloads, want 1", got)
	}
}
