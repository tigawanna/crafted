package main

import (
	"bufio"
	"os"
	"strings"
)

// loadDevEnv reads KEY=value lines from path into the process environment,
// for `wails3 dev` only: it sets FRONTEND_DEVSERVER_URL, and an installed
// release must never pick up a stray .env from whatever folder it starts in.
// Variables already set in the shell win over the file.
func loadDevEnv(path string) {
	if os.Getenv("FRONTEND_DEVSERVER_URL") == "" {
		return
	}
	file, err := os.Open(path)
	if err != nil {
		return
	}
	defer file.Close()
	for key, value := range parseDotEnv(file) {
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
