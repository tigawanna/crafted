package firebase

import (
	"context"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/oauth2"
	googleauth "golang.org/x/oauth2/google" // renamed: this package has its own func google
)

const (
	identityAPI = "https://identitytoolkit.googleapis.com/v1"
	iamAPI      = "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/"
	cloudScope  = "https://www.googleapis.com/auth/cloud-platform"
	// callTimeout keeps a slow Google from holding up a request for long.
	callTimeout = 5 * time.Second
)

// google connects to the real Firebase, in one of two ways.
//
// A service-account key file (local work) signs by itself. Everywhere else this
// process has its own Google identity and borrows another: it asks the IAM API
// to sign, and to hand out access tokens, as serviceAccount. That is needed in
// production because Firebase only accepts tokens signed by an account of its
// own project, and the server runs in a different one.
func google(serviceAccount string) (*connection, error) {
	background := context.Background() // token refreshes outlive any request
	found, err := googleauth.FindDefaultCredentials(background, cloudScope)
	if err != nil {
		return nil, fmt.Errorf("no Google credentials: %w", err)
	}
	var file struct {
		Type        string `json:"type"`
		ClientEmail string `json:"client_email"`
		PrivateKey  string `json:"private_key"`
	}
	if len(found.JSON) > 0 {
		if err := json.Unmarshal(found.JSON, &file); err != nil {
			return nil, errors.New("the Google credentials file is not JSON")
		}
	}
	own := withToken(found.TokenSource)
	if file.Type == "service_account" {
		return withKey(own, file.ClientEmail, file.PrivateKey)
	}
	if serviceAccount == "" {
		return nil, errors.New("FIREBASE_SERVICE_ACCOUNT_EMAIL is not set")
	}
	return borrowed(own, iamAPI, identityAPI, serviceAccount), nil
}

func withKey(client *http.Client, email, privateKey string) (*connection, error) {
	block, _ := pem.Decode([]byte(privateKey))
	if block == nil {
		return nil, errors.New("the service account file has no private key")
	}
	key, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		return nil, errors.New("the service account's private key cannot be read")
	}
	return &connection{
		api: identityAPI, client: client, account: email,
		sign: func(_ context.Context, claims jwt.MapClaims) (string, error) {
			return jwt.NewWithClaims(jwt.SigningMethodRS256, claims).SignedString(key)
		},
	}, nil
}

func borrowed(own *http.Client, iam, identity, serviceAccount string) *connection {
	return &connection{
		api: identity,
		// ReuseTokenSource keeps a token until shortly before it expires.
		client:  withToken(oauth2.ReuseTokenSource(nil, impersonation{own, iam + serviceAccount})),
		account: serviceAccount,
		sign: func(ctx context.Context, claims jwt.MapClaims) (string, error) {
			payload, err := json.Marshal(claims)
			if err != nil {
				return "", err
			}
			var signed struct {
				SignedJWT string `json:"signedJwt"`
			}
			err = post(ctx, own, iam+serviceAccount+":signJwt", map[string]any{"payload": string(payload)}, &signed)
			return signed.SignedJWT, err
		},
	}
}

// impersonation gets access tokens as another service account. It has a Token
// method, which is all oauth2.TokenSource asks for.
type impersonation struct {
	own     *http.Client
	account string
}

func (i impersonation) Token() (*oauth2.Token, error) {
	var token struct {
		AccessToken string    `json:"accessToken"`
		ExpireTime  time.Time `json:"expireTime"`
	}
	body := map[string]any{"scope": []string{cloudScope}, "lifetime": "3600s"}
	if err := post(context.Background(), i.own, i.account+":generateAccessToken", body, &token); err != nil {
		return nil, fmt.Errorf("act as the Firebase service account: %w", err)
	}
	return &oauth2.Token{AccessToken: token.AccessToken, Expiry: token.ExpireTime}, nil
}

func withToken(source oauth2.TokenSource) *http.Client {
	return &http.Client{Timeout: callTimeout, Transport: &oauth2.Transport{Source: source}}
}

// emulator connects to the local Auth Emulator, which takes unsigned tokens and
// a fixed password.
func emulator(host string) *connection {
	return &connection{
		api:     "http://" + host + "/identitytoolkit.googleapis.com/v1",
		client:  withToken(oauth2.StaticTokenSource(&oauth2.Token{AccessToken: "owner"})),
		account: "firebase-auth-emulator@example.com",
		sign: func(_ context.Context, claims jwt.MapClaims) (string, error) {
			return jwt.NewWithClaims(jwt.SigningMethodNone, claims).SignedString(jwt.UnsafeAllowNoneSignatureType)
		},
	}
}
