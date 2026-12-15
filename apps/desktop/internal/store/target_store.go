package store

import (
	"database/sql"
	"errors"
	"fmt"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// The saved sync target: URL and forward flag in the desktop-only
// desktop_sync_server table, the pasted token in the OS keychain (s.secrets).
// None of it syncs.

// SyncTargetInfo is what Settings shows. The token itself never goes back to
// the frontend; HasToken only says one is saved.
type SyncTargetInfo struct {
	URL         string `json:"url"`         // the custom events URL, "" for the official server
	Custom      bool   `json:"custom"`      // true when URL is set
	HasToken    bool   `json:"hasToken"`    // a pasted token is saved
	ForwardAuth bool   `json:"forwardAuth"` // the Cravfted sign-in is sent instead
	DefaultURL  string `json:"defaultUrl"`  // the Cravfted events URL used when no custom one is set; "" when this build has none
}

// readTarget loads the saved choice; the zero targetConfig when none is saved.
func (s *Service) readTarget(db *opened) (targetConfig, error) {
	var cfg targetConfig
	err := db.pool.QueryRow("SELECT url, forward_auth FROM desktop_sync_server WHERE id = 1").
		Scan(&cfg.URL, &cfg.ForwardAuth) // database/sql scans INTEGER 0/1 into a bool
	if errors.Is(err, sql.ErrNoRows) {
		return targetConfig{}, nil // no row: the official server
	}
	if err != nil {
		return targetConfig{}, err
	}
	if cfg.Token, err = s.secrets.Get(); err != nil {
		return targetConfig{}, fmt.Errorf("read sync token: %w", err)
	}
	return cfg, nil
}

// loadTarget restores the saved custom server at Open. Called with s.mu held,
// so it must not call any method that takes s.mu.
func (s *Service) loadTarget(db *opened) error {
	if s.target == nil {
		return nil
	}
	cfg, err := s.readTarget(db)
	if err != nil {
		return err
	}
	s.target.set(cfg)
	return nil
}

// SyncTarget returns the server this device syncs with.
func (s *Service) SyncTarget() (SyncTargetInfo, error) {
	db, err := s.current()
	if err != nil {
		return SyncTargetInfo{}, err
	}
	cfg, err := s.readTarget(db)
	if err != nil {
		return SyncTargetInfo{}, err
	}
	return SyncTargetInfo{
		URL:         cfg.URL,
		Custom:      cfg.URL != "",
		HasToken:    cfg.URL != "" && cfg.Token != "",
		ForwardAuth: cfg.ForwardAuth,
		DefaultURL:  s.officialURL(),
	}, nil
}

// officialURL is the Cravfted events URL this build syncs with by default.
func (s *Service) officialURL() string {
	if s.target == nil {
		return ""
	}
	if official, ok := s.target.official.(es.HTTPTransport); ok {
		return official.PushURL
	}
	return ""
}

// saveTarget persists cfg, then switches the transport. URL "" removes it all:
// back to the official server.
func (s *Service) saveTarget(cfg targetConfig) error {
	db, err := s.current()
	if err != nil {
		return err
	}
	if cfg.URL == "" {
		if _, err := db.pool.Exec("DELETE FROM desktop_sync_server"); err != nil {
			return err
		}
		if err := s.secrets.Delete(); err != nil {
			return err
		}
		s.target.set(targetConfig{})
		return nil
	}
	// Upsert: insert row 1, or replace its values when it already exists.
	if _, err := db.pool.Exec(`INSERT INTO desktop_sync_server (id, url, forward_auth) VALUES (1, ?, ?)
		ON CONFLICT (id) DO UPDATE SET url = excluded.url, forward_auth = excluded.forward_auth`,
		cfg.URL, cfg.ForwardAuth); err != nil {
		return err
	}
	if cfg.Token == "" {
		err = s.secrets.Delete()
	} else {
		err = s.secrets.Set(cfg.Token)
	}
	if err != nil {
		return fmt.Errorf("save sync token: %w", err)
	}
	s.target.set(cfg)
	return nil
}
