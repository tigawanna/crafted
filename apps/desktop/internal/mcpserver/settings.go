package mcpserver

import (
	"encoding/json"
	"os"
	"path/filepath"
)

// Settings is the user's choice on Settings → Agents.
type Settings struct {
	// Enabled serves MCP while the app is open, so an agent's edits go
	// through the app and show in the window at once.
	Enabled bool `json:"enabled"`
}

// defaultSettings: on. The endpoint is loopback only, refuses browsers, and
// gives an agent nothing it can't already do with `cravfted mcp`; off, that
// same agent writes behind the window's back instead.
func defaultSettings() Settings { return Settings{Enabled: true} }

// loadSettings decodes the file over the defaults, so a missing or broken
// file, or one without the field, means "on".
func loadSettings(path string) Settings {
	data, err := os.ReadFile(path)
	if err != nil {
		return defaultSettings()
	}
	settings := defaultSettings()
	if err := json.Unmarshal(data, &settings); err != nil {
		return defaultSettings()
	}
	return settings
}

func saveSettings(path string, settings Settings) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	data, err := json.MarshalIndent(settings, "", "  ")
	if err != nil {
		return err
	}
	// Temp file, then rename: a rename is atomic, so a crash mid-write never
	// leaves half a settings file.
	temp := path + ".tmp"
	if err := os.WriteFile(temp, data, 0o600); err != nil {
		return err
	}
	return os.Rename(temp, path)
}
