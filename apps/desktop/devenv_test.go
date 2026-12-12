package main

import (
	"os"
	"path/filepath"
	"testing"
)

func writeEnvFile(t *testing.T, body string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), ".env")
	if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestLoadDevEnvOnlyInDevAndShellWins(t *testing.T) {
	path := writeEnvFile(t, `
# comment
export CRAVFTED_TEST_A="https://api.example.com"
CRAVFTED_TEST_B='https://web.example.com'
CRAVFTED_TEST_C=plain # trailing comment
CRAVFTED_TEST_SHELL=from-file
not a pair
`)
	for _, key := range []string{"CRAVFTED_TEST_A", "CRAVFTED_TEST_B", "CRAVFTED_TEST_C"} {
		t.Setenv(key, "")
		_ = os.Unsetenv(key)
	}
	t.Setenv("CRAVFTED_TEST_SHELL", "from-shell")

	// Not a dev run: nothing is read.
	t.Setenv("FRONTEND_DEVSERVER_URL", "")
	loadDevEnv(path)
	if _, set := os.LookupEnv("CRAVFTED_TEST_A"); set {
		t.Fatal("release build read .env")
	}

	t.Setenv("FRONTEND_DEVSERVER_URL", "http://localhost:6274")
	loadDevEnv(path)
	want := map[string]string{
		"CRAVFTED_TEST_A":     "https://api.example.com",
		"CRAVFTED_TEST_B":     "https://web.example.com",
		"CRAVFTED_TEST_C":     "plain",
		"CRAVFTED_TEST_SHELL": "from-shell",
	}
	for key, value := range want {
		if got := os.Getenv(key); got != value {
			t.Errorf("%s = %q, want %q", key, got, value)
		}
	}
}
