package auth

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"net/http"
	"strings"
	"testing"
	"time"
)

func TestPKCEMatchesRFC7636(t *testing.T) {
	// Unpadded base64url of SHA-256, same as the Nest side checks.
	const verifier = "c2VjcmV0LXZlcmlmaWVyLWZvci1kZXNrdG9wLWhhbmRvZmYtdGVzdHM"
	sum := sha256.Sum256([]byte(verifier))
	if got, want := s256(verifier), base64.RawURLEncoding.EncodeToString(sum[:]); got != want {
		t.Fatalf("s256 = %q, want %q", got, want)
	}
	p, err := newPKCE()
	if err != nil {
		t.Fatal(err)
	}
	if len(p.Verifier) != 43 || len(p.Challenge) != 43 || len(p.State) != 32 {
		t.Fatalf("unexpected lengths: %+v", p)
	}
	if p.Challenge != s256(p.Verifier) {
		t.Fatal("challenge does not match verifier")
	}
}

func TestSameState(t *testing.T) {
	if !sameState("abc", "abc") || sameState("abc", "abd") || sameState("", "") {
		t.Fatal("sameState misbehaves")
	}
}

func TestParseCallback(t *testing.T) {
	const redirect = "cravfted://auth/callback"
	got, err := parseCallback(redirect+"?code=c1&state=s1", redirect)
	if err != nil || got.Code != "c1" || got.State != "s1" {
		t.Fatalf("got %+v, %v", got, err)
	}
	for _, raw := range []string{
		"cravfted-dev://auth/callback?code=c1&state=s1",
		"cravfted://auth/callback/x?code=c1&state=s1",
		redirect + "?code=c1",
		redirect,
	} {
		if _, err := parseCallback(raw, redirect); err == nil {
			t.Errorf("accepted %q", raw)
		}
	}
}

func TestLoopbackDeliversOnce(t *testing.T) {
	l, err := startLoopback()
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	if !strings.HasPrefix(l.redirect, "http://127.0.0.1:") || !strings.HasSuffix(l.redirect, callbackPath) {
		t.Fatalf("redirect = %q", l.redirect)
	}
	bad, err := http.Get(l.redirect + "?code=only")
	if err != nil {
		t.Fatal(err)
	}
	bad.Body.Close()
	if bad.StatusCode != http.StatusBadRequest {
		t.Fatalf("missing state status = %d", bad.StatusCode)
	}
	for range 2 {
		res, err := http.Get(l.redirect + "?code=c1&state=s1")
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	got, err := l.Wait(ctx)
	if err != nil || got.Code != "c1" {
		t.Fatalf("got %+v, %v", got, err)
	}
}

func TestSignInURL(t *testing.T) {
	got := signInURL("https://web.example", pkce{Challenge: "ch", State: "st"}, "cravfted://auth/callback")
	want := "https://web.example/auth/desktop?codeChallenge=ch&redirectUri=cravfted%3A%2F%2Fauth%2Fcallback&state=st"
	if got != want {
		t.Fatalf("got %q", got)
	}
}
