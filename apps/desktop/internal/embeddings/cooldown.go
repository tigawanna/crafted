package embeddings

import (
	"encoding/json"
	"os"
	"path/filepath"
)

// Cool-down is the user's switch for the rests in pacing.go. On (the
// default), background passes rest after every embed and rest longer as the
// CPU heats up. Off, they embed back to back: faster, but one core sits in
// full turbo and the fans spin up (docs/desktop/06 has the numbers). Manual
// passes never rest either way.

// indexPrefs is the on-disk shape of the indexer's user settings, a small
// JSON file next to embeddings.json. The struct tag `json:"coolDown"` names
// the key in the file.
type indexPrefs struct {
	CoolDown bool `json:"coolDown"`
}

// defaultIndexPrefs is what a new install, or an unreadable file, gets.
func defaultIndexPrefs() indexPrefs { return indexPrefs{CoolDown: true} }

// loadIndexPrefs reads the file over the defaults, so a key missing from an
// older file keeps its default instead of becoming the zero value (false).
func loadIndexPrefs(path string) indexPrefs {
	prefs := defaultIndexPrefs()
	if path == "" {
		return prefs
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return prefs
	}
	loaded := prefs
	if json.Unmarshal(raw, &loaded) != nil {
		return prefs
	}
	return loaded
}

// saveIndexPrefs writes the file atomically (temporary file, then rename).
func saveIndexPrefs(path string, prefs indexPrefs) error {
	if path == "" {
		return nil
	}
	raw, err := json.Marshal(prefs)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	temporary := path + ".part"
	if err := os.WriteFile(temporary, raw, 0o644); err != nil {
		return err
	}
	return os.Rename(temporary, path)
}

// CoolDown reports whether background passes rest between embeds.
func (ix *Indexer) CoolDown() bool { return ix.coolDown.Load() }

// SetCoolDown turns the rests on or off and saves the choice. It takes
// effect from the next embed, mid-pass included: the pass reads the flag
// before each rest.
func (ix *Indexer) SetCoolDown(on bool) error {
	ix.coolDown.Store(on)
	return saveIndexPrefs(ix.opts.PrefsPath, indexPrefs{CoolDown: on})
}
