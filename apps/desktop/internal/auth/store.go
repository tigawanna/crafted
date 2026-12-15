package auth

import (
	"errors"
	"sync"

	"github.com/zalando/go-keyring"
)

// tokenStore holds the Firebase refresh token. Only the refresh token is
// persisted; ID tokens live in memory and are re-minted on demand.
type tokenStore interface {
	Load() (string, error)
	Save(token string) error
	Delete() error
	// Persistent is false when the OS keychain is unavailable and the
	// session will not survive a restart.
	Persistent() bool
}

const (
	keyringService = "com.cravfted.desktop"
	keyringUser    = "firebase-refresh-token"
)

// keychainStore uses the OS keychain (macOS Keychain, Windows Credential
// Manager, Secret Service on Linux) and falls back to memory when it fails,
// e.g. a Linux desktop without a Secret Service provider.
type keychainStore struct {
	mu       sync.Mutex
	fallback string
	inMemory bool
}

func newKeychainStore() *keychainStore {
	return &keychainStore{}
}

func (k *keychainStore) Load() (string, error) {
	k.mu.Lock()
	defer k.mu.Unlock()
	if k.inMemory {
		return k.fallback, nil
	}
	token, err := keyring.Get(keyringService, keyringUser)
	if errors.Is(err, keyring.ErrNotFound) {
		return "", nil
	}
	return token, err
}

func (k *keychainStore) Save(token string) error {
	k.mu.Lock()
	defer k.mu.Unlock()
	if !k.inMemory {
		if err := keyring.Set(keyringService, keyringUser, token); err == nil {
			return nil
		}
		k.inMemory = true
	}
	k.fallback = token
	return nil
}

func (k *keychainStore) Delete() error {
	k.mu.Lock()
	defer k.mu.Unlock()
	k.fallback = ""
	if k.inMemory {
		return nil
	}
	err := keyring.Delete(keyringService, keyringUser)
	if errors.Is(err, keyring.ErrNotFound) {
		return nil
	}
	return err
}

func (k *keychainStore) Persistent() bool {
	k.mu.Lock()
	defer k.mu.Unlock()
	return !k.inMemory
}
