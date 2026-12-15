package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"time"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// SwitchResult reports a server change.
type SwitchResult struct {
	Uploaded   int    `json:"uploaded"`   // rows queued for the new server
	BackupPath string `json:"backupPath"` // the library as it was before the move
}

var errSwitching = errors.New("store: moving to another sync server, try again in a moment")

// SyncTargetInput is what Settings sends to SetSyncTarget.
type SyncTargetInput struct {
	URL         string `json:"url"`         // "" = the official server
	Token       string `json:"token"`       // pasted Bearer token, may be ""
	KeepToken   bool   `json:"keepToken"`   // reuse the saved token when Token is ""
	ForwardAuth bool   `json:"forwardAuth"` // send the Cravfted sign-in instead of Token
}

// SetSyncTarget points sync at input.URL ("" = the official server).
//
// Changing the server moves the library rather than losing it:
//  1. every synced row is written to a JSON backup in the data folder;
//  2. the replica is reset without events (pull cursor and server identity
//     too, so the new server is not mistaken for a rebuilt old one);
//  3. the transport switches;
//  4. every row is inserted again in one write. That authors one insert event
//     per row, so the next sync uploads the whole library, then pulls what the
//     new server already holds.
//
// Changing only the token or the forward setting (same URL) skips all of that.
func (s *Service) SetSyncTarget(input SyncTargetInput) (SwitchResult, error) {
	if s.target == nil {
		return SwitchResult{}, es.ErrNoTransport
	}
	cfg := targetConfig{Token: input.Token}
	if input.URL != "" {
		valid, err := validateTargetURL(input.URL)
		if err != nil {
			return SwitchResult{}, err
		}
		cfg.URL = valid
		cfg.ForwardAuth = input.ForwardAuth
	}
	before, err := s.SyncTarget()
	if err != nil {
		return SwitchResult{}, err
	}
	if input.KeepToken && cfg.Token == "" && cfg.URL != "" {
		if cfg.Token, err = s.secrets.Get(); err != nil {
			return SwitchResult{}, err
		}
	}
	if cfg.URL == before.URL {
		return SwitchResult{}, s.saveTarget(cfg)
	}

	// Shut the gate first, then wait out a sync already running, so nothing
	// pushes or pulls against either server while rows are moved.
	s.mu.Lock()
	if s.switching {
		s.mu.Unlock()
		return SwitchResult{}, errSwitching
	}
	s.switching = true
	s.mu.Unlock()
	// defer with a func literal: runs on every return below, success or error.
	defer func() {
		s.mu.Lock()
		s.switching = false
		s.mu.Unlock()
	}()
	return s.moveLibrary(cfg)
}

func (s *Service) moveLibrary(cfg targetConfig) (SwitchResult, error) {
	db, err := s.current()
	if err != nil {
		return SwitchResult{}, err
	}
	ctx := context.Background()
	if err := waitForIdle(ctx, db.engine); err != nil {
		return SwitchResult{}, err
	}
	rows := make(map[string][]es.Payload, len(db.synced))
	total := 0
	for _, id := range db.synced {
		if rows[id], err = s.Query(id, es.Query{}); err != nil {
			return SwitchResult{}, err
		}
		total += len(rows[id])
	}
	backup, err := writeSwitchBackup(filepath.Dir(s.path), rows)
	if err != nil {
		return SwitchResult{}, err
	}
	if _, err := db.engine.ResetLocalReplica(ctx, es.ResetOptions{DiscardPending: true}); err != nil {
		return SwitchResult{}, err
	}
	if err := s.saveTarget(cfg); err != nil {
		return SwitchResult{BackupPath: backup}, err
	}
	err = db.engine.Write(ctx, func(w *es.Writer) error {
		for _, id := range db.synced {
			for _, row := range rows[id] {
				if err := w.Insert(ctx, id, map[string]any(row)); err != nil {
					return fmt.Errorf("re-insert %s: %w", id, err)
				}
			}
		}
		return nil
	})
	if err != nil {
		return SwitchResult{BackupPath: backup}, fmt.Errorf("%w (the library is saved in %s)", err, backup)
	}
	if s.emit != nil {
		for _, id := range db.synced {
			s.emit(es.Change{Collection: id, Type: ResetChange, Origin: "local"})
		}
	}
	return SwitchResult{Uploaded: total, BackupPath: backup}, nil
}

// waitForIdle polls until no sync is running. The gate is already shut, so
// once the current run ends no new one starts. A ticker fires every interval;
// select waits for whichever comes first: a tick or the timeout.
func waitForIdle(ctx context.Context, engine *es.Engine) error {
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel() // releases the timer even when we return early
	ticker := time.NewTicker(100 * time.Millisecond)
	defer ticker.Stop()
	for {
		status, err := engine.SyncStatus(ctx)
		if err != nil {
			return err
		}
		if !status.IsSyncing {
			return nil
		}
		select {
		case <-ticker.C:
		case <-ctx.Done():
			return errors.New("store: a sync is still running, try again shortly")
		}
	}
}

// writeSwitchBackup saves the rows as JSON (collection id → rows) next to the
// database, so a failed move never loses the library.
func writeSwitchBackup(dir string, rows map[string][]es.Payload) (string, error) {
	path := filepath.Join(dir, "backups", fmt.Sprintf("before-sync-switch-%d.json", time.Now().Unix()))
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return "", err
	}
	data, err := json.MarshalIndent(rows, "", "  ")
	if err != nil {
		return "", err
	}
	return path, os.WriteFile(path, data, 0o600)
}
