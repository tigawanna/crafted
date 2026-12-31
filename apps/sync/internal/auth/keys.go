package auth

import (
	"context"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"net/http"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const (
	keysTTL        = time.Hour
	keysRetryAfter = time.Minute
)

// KeySet holds Google's public signing keys, downloaded on first use.
// Google rotates them every few days and publishes new ones ahead of time.
type KeySet struct {
	url    string
	client *http.Client

	// mu guards the two fields below. HTTP handlers run in one goroutine per
	// request, so several can ask for a key at the same moment.
	//
	// Unlike most locks in this repo it is held during the download, on
	// purpose: after a cold start the first few requests all need the same
	// keys, and waiting for one download beats starting several. It cannot
	// deadlock, because the download never calls back into KeySet, and the
	// client's timeout limits how long anyone waits.
	mu      sync.Mutex
	keys    map[string]*rsa.PublicKey
	fetched time.Time
}

// NewKeySet reads keys in JWKS format from url.
func NewKeySet(url string) *KeySet {
	return &KeySet{url: url, client: &http.Client{Timeout: 10 * time.Second}}
}

// find returns the key a token names in its "kid" header.
func (k *KeySet) find(ctx context.Context, id string) (*rsa.PublicKey, error) {
	k.mu.Lock()
	defer k.mu.Unlock() // runs when find returns, on every path below

	age := time.Since(k.fetched)
	// The "comma ok" lookup: ok is false when the key is not in the map.
	key, ok := k.keys[id]
	if ok && age < keysTTL {
		return key, nil
	}
	// An unknown id may be a freshly rotated key, so look again, but at most
	// once a minute: otherwise made-up ids would make us call Google each time.
	if !ok && age < keysRetryAfter {
		return nil, errors.New("unknown signing key")
	}
	keys, err := k.download(ctx)
	if err != nil {
		return nil, err
	}
	k.keys, k.fetched = keys, time.Now()
	if key, ok = keys[id]; !ok {
		return nil, errors.New("unknown signing key")
	}
	return key, nil
}

func (k *KeySet) download(ctx context.Context) (map[string]*rsa.PublicKey, error) {
	// WithoutCancel: if the caller hangs up, the others waiting still want
	// these keys. The client timeout still ends a stuck download.
	request, err := http.NewRequestWithContext(context.WithoutCancel(ctx), http.MethodGet, k.url, nil)
	if err != nil {
		return nil, err
	}
	response, err := k.client.Do(request)
	if err != nil {
		return nil, fmt.Errorf("download signing keys: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("download signing keys: HTTP %d", response.StatusCode)
	}
	var body struct {
		Keys []struct{ Kid, N, E string }
	}
	if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
		return nil, fmt.Errorf("download signing keys: %w", err)
	}
	keys := make(map[string]*rsa.PublicKey, len(body.Keys))
	for _, key := range body.Keys {
		n, errN := base64.RawURLEncoding.DecodeString(key.N)
		e, errE := base64.RawURLEncoding.DecodeString(key.E)
		if errN != nil || errE != nil {
			continue // not an RSA key we understand
		}
		keys[key.Kid] = &rsa.PublicKey{
			N: new(big.Int).SetBytes(n),
			E: int(new(big.Int).SetBytes(e).Int64()),
		}
	}
	return keys, nil
}

// verify checks a token's signature, expiry and audience, and fills claims.
// claims is a pointer to a struct that embeds jwt.RegisteredClaims.
func (k *KeySet) verify(ctx context.Context, token, audience string, claims jwt.Claims) error {
	// The function literal is a closure: it keeps using ctx and k from here
	// when the parser calls it later.
	_, err := jwt.ParseWithClaims(token, claims, func(parsed *jwt.Token) (any, error) {
		id, _ := parsed.Header["kid"].(string)
		return k.find(ctx, id)
	},
		// Pin the algorithm: a token must not get to choose how it is checked.
		jwt.WithValidMethods([]string{"RS256"}),
		jwt.WithAudience(audience),
		jwt.WithExpirationRequired(),
		jwt.WithIssuedAt(),
		jwt.WithLeeway(30*time.Second),
	)
	return err
}
