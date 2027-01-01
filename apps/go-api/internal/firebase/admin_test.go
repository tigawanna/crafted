package firebase

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

// fakeGoogle stands in for the IAM and Identity Toolkit APIs. It only accepts
// Identity Toolkit calls that carry the borrowed account's token.
type fakeGoogle struct {
	claims       string
	tokensIssued int
}

func (g *fakeGoogle) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	var body map[string]any
	json.NewDecoder(r.Body).Decode(&body)
	answer := map[string]any{}
	bearer := r.Header.Get("Authorization")
	switch _, action, _ := strings.Cut(r.URL.Path, ":"); {
	case action == "generateAccessToken" && r.URL.Path == "/iam/auth@firebase:generateAccessToken":
		g.tokensIssued++
		answer = map[string]any{"accessToken": "borrowed", "expireTime": time.Now().Add(time.Hour)}
	case action == "signJwt":
		// Sign with nothing, so the test can read the payload back.
		var claims jwt.MapClaims
		json.Unmarshal([]byte(body["payload"].(string)), &claims)
		signed, _ := jwt.NewWithClaims(jwt.SigningMethodNone, claims).SignedString(jwt.UnsafeAllowNoneSignatureType)
		answer["signedJwt"] = signed
	case bearer != "Bearer borrowed":
		w.WriteHeader(http.StatusForbidden)
	case r.URL.Path == "/id/projects/p/accounts:lookup":
		if body["localId"].([]any)[0] == "ann" {
			answer["users"] = []any{map[string]any{"customAttributes": g.claims}}
		}
	case r.URL.Path == "/id/projects/p/accounts:update":
		g.claims = body["customAttributes"].(string)
	}
	json.NewEncoder(w).Encode(answer)
}

func newAdmin(t *testing.T, g *fakeGoogle) *Admin {
	t.Helper()
	server := httptest.NewServer(g)
	t.Cleanup(server.Close)
	shared := borrowed(server.Client(), server.URL+"/iam/", server.URL+"/id", "auth@firebase")
	return &Admin{projectID: "p", connect: func() (*connection, error) { return shared, nil }}
}

func TestSetClaims(t *testing.T) {
	google := &fakeGoogle{claims: `{"theirs":1,"waitlist":false}`}
	admin := newAdmin(t, google)
	for range 2 {
		if err := admin.SetClaims(context.Background(), "ann", map[string]any{"waitlist": true}); err != nil {
			t.Fatal(err)
		}
	}
	if google.claims != `{"theirs":1,"waitlist":true}` {
		t.Errorf("claims this app does not own were lost: %s", google.claims)
	}
	if google.tokensIssued != 1 {
		t.Errorf("asked for %d access tokens while one was still valid", google.tokensIssued)
	}
	if err := admin.SetClaims(context.Background(), "nobody", nil); err == nil {
		t.Error("accepted a user Firebase does not know")
	}
	huge := map[string]any{"text": strings.Repeat("x", maxClaims)}
	if err := admin.SetClaims(context.Background(), "ann", huge); err == nil {
		t.Error("accepted more claims than Firebase stores")
	}
}

func TestCustomToken(t *testing.T) {
	for name, admin := range map[string]*Admin{
		"as the Firebase account": newAdmin(t, &fakeGoogle{}),
		"emulator":                New("p", "127.0.0.1:1", ""),
	} {
		t.Run(name, func(t *testing.T) {
			token, err := admin.CustomToken(context.Background(), "ann")
			if err != nil {
				t.Fatal(err)
			}
			claims := jwt.MapClaims{}
			if _, _, err := jwt.NewParser().ParseUnverified(token, claims); err != nil {
				t.Fatal(err)
			}
			if claims["uid"] != "ann" || claims["aud"] != customTokenAudience || claims["iss"] != claims["sub"] || claims["iss"] == "" {
				t.Errorf("wrong claims: %v", claims)
			}
		})
	}
}
