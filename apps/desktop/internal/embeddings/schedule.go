package embeddings

import (
	"encoding/json"
	"os"
	"path/filepath"
)

// indexSchedule is the on-disk shape of the re-index schedule. It lives in
// a small JSON file next to embeddings.json, not in local.db: it is a
// preference of this install, like the active model.
type indexSchedule struct {
	LastFullRun int64 `json:"lastFullRun"`
}

// loadLastFullRun reads the last full re-index (0 when none or unreadable).
func loadLastFullRun(path string) int64 {
	if path == "" {
		return 0
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return 0
	}
	var schedule indexSchedule
	if json.Unmarshal(raw, &schedule) != nil {
		return 0
	}
	return schedule.LastFullRun
}

// saveLastFullRun writes it atomically: a temporary file, then a rename, so
// a crash never leaves half a file. Errors are ignored: the worst case is
// one extra re-index.
func saveLastFullRun(path string, at int64) {
	if path == "" {
		return
	}
	raw, err := json.Marshal(indexSchedule{LastFullRun: at})
	if err != nil {
		return
	}
	_ = os.MkdirAll(filepath.Dir(path), 0o755)
	temporary := path + ".part"
	if os.WriteFile(temporary, raw, 0o644) == nil {
		_ = os.Rename(temporary, path)
	}
}
