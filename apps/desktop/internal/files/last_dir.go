package files

import (
	"encoding/json"
	"os"
	"path/filepath"
)

// state is what statePath holds. The struct tag `json:"lastDir"` names the
// field in the file; Go's field name stays capitalized so encoding/json can
// see it (it only reads exported fields).
type state struct {
	LastDir string `json:"lastDir"`
}

// startDir is where the Save dialog opens: the folder of the last save while
// it still exists, otherwise the default.
func (s *Service) startDir() string {
	data, err := os.ReadFile(s.statePath)
	if err == nil {
		var saved state
		if json.Unmarshal(data, &saved) == nil && saved.LastDir != "" {
			if info, err := os.Stat(saved.LastDir); err == nil && info.IsDir() {
				return saved.LastDir
			}
		}
	}
	return s.defaultDir
}

// rememberDir stores dir for the next save. A failure only costs the user the
// convenience, so it is logged, not returned: the file itself was saved.
func (s *Service) rememberDir(dir string) {
	data, _ := json.Marshal(state{LastDir: dir}) // a struct of strings can't fail
	err := os.MkdirAll(filepath.Dir(s.statePath), 0o700)
	if err == nil {
		err = os.WriteFile(s.statePath, data, 0o600)
	}
	if err != nil && s.log != nil {
		s.log.Warn("files: last save folder not remembered", "error", err)
	}
}
