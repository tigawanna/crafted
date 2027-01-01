// Package firebase does the two things this server changes in Firebase
// Authentication: sign a token that lets the desktop app sign in, and store a
// user's claims (small facts carried inside their ID token).
package firebase

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

// customTokenAudience is fixed by Google for every custom token.
const customTokenAudience = "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit"

// maxClaims is Firebase's limit for all of one user's claims as JSON.
const maxClaims = 1000

// Admin talks to one Firebase project.
type Admin struct {
	projectID string
	// connect finds credentials on first use, so a computer without any can
	// still run everything that does not need them.
	connect func() (*connection, error)
}

// connection is how to reach Firebase once the credentials are known.
type connection struct {
	// api is the address of the Identity Toolkit API, or of the emulator.
	api string
	// client adds the access token to every request.
	client *http.Client
	// account is the service account tokens are signed as.
	account string
	sign    func(ctx context.Context, claims jwt.MapClaims) (string, error)
}

// New prepares the client. emulatorHost is set only for local work.
// serviceAccount is the account in the Firebase project to act as; it may be
// empty when a key file or the emulator is used.
func New(projectID, emulatorHost, serviceAccount string) *Admin {
	connect := func() (*connection, error) { return google(serviceAccount) }
	if emulatorHost != "" {
		connect = func() (*connection, error) { return emulator(emulatorHost), nil }
	}
	// OnceValues runs connect for the first caller; every other goroutine that
	// asks meanwhile waits for that one result instead of starting its own.
	return &Admin{projectID: projectID, connect: sync.OnceValues(connect)}
}

// CustomToken signs a token that a Firebase client exchanges for a session as
// this user. Whoever holds it is that user, so it is never logged.
func (a *Admin) CustomToken(ctx context.Context, uid string) (string, error) {
	connection, err := a.connect()
	if err != nil {
		return "", err
	}
	now := time.Now()
	token, err := connection.sign(ctx, jwt.MapClaims{
		"iss": connection.account, "sub": connection.account, "aud": customTokenAudience,
		"iat": now.Unix(), "exp": now.Add(time.Hour).Unix(), "uid": uid,
	})
	if err != nil {
		return "", fmt.Errorf("sign custom token: %w", err)
	}
	return token, nil
}

// SetClaims stores claims on the user. Firebase replaces them all at once, so
// the current ones are read first and claims this app does not own are kept.
func (a *Admin) SetClaims(ctx context.Context, uid string, claims map[string]any) error {
	connection, err := a.connect()
	if err != nil {
		return err
	}
	accounts := connection.api + "/projects/" + a.projectID + "/accounts"
	var found struct {
		Users []struct {
			CustomAttributes string `json:"customAttributes"`
		} `json:"users"`
	}
	lookup := map[string]any{"localId": []string{uid}}
	if err := post(ctx, connection.client, accounts+":lookup", lookup, &found); err != nil {
		return fmt.Errorf("find Firebase user: %w", err)
	}
	if len(found.Users) == 0 {
		return fmt.Errorf("find Firebase user: there is none with this id")
	}
	merged := map[string]any{}
	if current := found.Users[0].CustomAttributes; current != "" {
		if err := json.Unmarshal([]byte(current), &merged); err != nil {
			return fmt.Errorf("read current claims: %w", err)
		}
	}
	for name, value := range claims {
		merged[name] = value
	}
	encoded, err := json.Marshal(merged)
	if err != nil {
		return fmt.Errorf("encode claims: %w", err)
	}
	if len(encoded) > maxClaims {
		return fmt.Errorf("claims take %d bytes, Firebase allows %d", len(encoded), maxClaims)
	}
	update := map[string]any{"localId": uid, "customAttributes": string(encoded)}
	if err := post(ctx, connection.client, accounts+":update", update, nil); err != nil {
		return fmt.Errorf("store claims: %w", err)
	}
	return nil
}

// post sends JSON and decodes the JSON answer into out, unless out is nil.
func post(ctx context.Context, client *http.Client, address string, body, out any) error {
	encoded, err := json.Marshal(body)
	if err != nil {
		return err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, address, bytes.NewReader(encoded))
	if err != nil {
		return err
	}
	request.Header.Set("Content-Type", "application/json")
	response, err := client.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	answer, err := io.ReadAll(io.LimitReader(response.Body, 1<<20))
	if err != nil {
		return err
	}
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("status %d: %.300s", response.StatusCode, answer)
	}
	if out == nil {
		return nil
	}
	return json.Unmarshal(answer, out)
}
