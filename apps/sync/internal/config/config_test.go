package config

import (
	"strings"
	"testing"
)

func load(values map[string]string) (Config, error) {
	// A method value would not fit here, so wrap the map lookup in a closure.
	return Load(func(name string) string { return values[name] })
}

func TestLoad(t *testing.T) {
	good := map[string]string{
		"POSTGRES_URL": "postgres://db", "FIREBASE_PROJECT_ID": "p",
		"FRONTEND_URL": "https://app.test/path", "SERVER_URL": "https://api.test",
	}
	config, err := load(good)
	if err != nil || config.Port != 5050 || config.PoolMax != 2 || config.BehindGateway() {
		t.Fatalf("%+v, %v", config, err)
	}
	if strings.Join(config.TrustedOrigins, " ") != "https://app.test https://api.test" {
		t.Fatalf("origins: %v", config.TrustedOrigins)
	}
}

func TestLoadReportsEveryProblem(t *testing.T) {
	_, err := load(map[string]string{
		"PORT": "x", "GATEWAY_BACKEND_AUDIENCE": "a", "FIREBASE_AUTH_EMULATOR_HOST": "localhost:9099", "FRONTEND_URL": "app",
	})
	for _, want := range []string{"PORT", "POSTGRES_URL", "FIREBASE_PROJECT_ID", "GATEWAY_SERVICE_ACCOUNT_EMAIL", "FIREBASE_AUTH_EMULATOR_HOST", "FRONTEND_URL"} {
		if err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("%s not reported: %v", want, err)
		}
	}
}
