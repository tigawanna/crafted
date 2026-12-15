// Package devenv loads apps/desktop/.env into the process environment during
// `wails3 dev`. It lives under internal/: Go refuses imports of an internal
// package from outside the module tree that contains it, so only this app can
// use it.
package devenv

import (
	"bufio"
	"os"
	"strings"
)

// Load reads KEY=value lines from path into the process environment,
// for `wails3 dev` only: it sets FRONTEND_DEVSERVER_URL, and an installed
// release must never pick up a stray .env from whatever folder it starts in.
// Variables already set in the shell win over the file.
func Load(path string) {
	if os.Getenv("FRONTEND_DEVSERVER_URL") == "" {
		return
	}
	file, err := os.Open(path)
	if err != nil {
		return
	}
	// `defer` runs file.Close when Load returns, on every path out of it.
	defer file.Close()
	for key, value := range parseDotEnv(file) {
		// "comma ok": LookupEnv's second result says whether the variable
		// exists at all, which tells an unset variable from one set to "".
		if _, set := os.LookupEnv(key); !set {
			_ = os.Setenv(key, value)
		}
	}
}

// parseDotEnv understands the common subset: blank lines, # comments,
// optional `export `, and values in single or double quotes.
func parseDotEnv(file *os.File) map[string]string {
	values := map[string]string{}
	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		line = strings.TrimPrefix(line, "export ")
		key, value, ok := strings.Cut(line, "=")
		key = strings.TrimSpace(key)
		if !ok || key == "" {
			continue
		}
		value = strings.TrimSpace(value)
		if len(value) >= 2 && (value[0] == '"' || value[0] == '\'') && value[len(value)-1] == value[0] {
			value = value[1 : len(value)-1]
		} else if comment := strings.Index(value, " #"); comment >= 0 {
			value = strings.TrimSpace(value[:comment])
		}
		values[key] = value
	}
	return values
}
