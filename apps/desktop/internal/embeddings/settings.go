package embeddings

import (
	"encoding/json"
	"os"
	"path/filepath"
)

// EmbeddingSettings are the user's choices in Settings → Embeddings. They
// live in a small JSON file (embeddings-indexer.json) and are shared in shape
// with Tangerine, so both apps offer the same switches.
//
// The struct tags (`json:"enabled"`) name the keys in the file and in the
// TypeScript type Wails generates for the page.
type EmbeddingSettings struct {
	// Enabled is the one switch for all background embedding. Off, nothing is
	// embedded and search falls back to keywords; edits made meanwhile are
	// caught up when it is turned back on.
	Enabled bool `json:"enabled"`
	// CoolDown rests between embeds, longer as the CPU heats up (pacing.go).
	CoolDown bool `json:"coolDown"`
	// Cores is how much of the processor one embed may use (threads.go).
	Cores CoreMode `json:"cores"`
}

// DefaultEmbeddingSettings is what a new install, an unreadable file, or a
// key missing from an older file gets.
func DefaultEmbeddingSettings() EmbeddingSettings {
	return EmbeddingSettings{Enabled: true, CoolDown: true, Cores: CoresBalanced}
}

// LoadEmbeddingSettings reads path over the defaults. Decoding into a value
// that already holds the defaults keeps them for any key the file lacks:
// json.Unmarshal only writes the fields it finds. Files written before these
// settings existed held just {"coolDown": …}, and still load correctly.
func LoadEmbeddingSettings(path string) EmbeddingSettings {
	settings := DefaultEmbeddingSettings()
	if path == "" {
		return settings
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return settings
	}
	loaded := settings
	if json.Unmarshal(raw, &loaded) != nil {
		return settings
	}
	return loaded.normalized()
}

// normalized replaces an unknown core mode (a typo in a hand-edited file)
// with the default.
func (s EmbeddingSettings) normalized() EmbeddingSettings {
	if s.Cores != CoresAll {
		s.Cores = CoresBalanced
	}
	return s
}

// saveEmbeddingSettings writes the file atomically: a temporary file in the
// same folder, then a rename, so a crash never leaves half a file behind.
func saveEmbeddingSettings(path string, settings EmbeddingSettings) error {
	if path == "" {
		return nil
	}
	raw, err := json.Marshal(settings)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	temporary, err := os.CreateTemp(filepath.Dir(path), filepath.Base(path)+".*.part")
	if err != nil {
		return err
	}
	// defer runs when the function returns; removing a file that was already
	// renamed away fails harmlessly, so this only cleans up on error paths.
	defer os.Remove(temporary.Name())
	if _, err := temporary.Write(raw); err != nil {
		temporary.Close()
		return err
	}
	if err := temporary.Close(); err != nil {
		return err
	}
	return os.Rename(temporary.Name(), path)
}
