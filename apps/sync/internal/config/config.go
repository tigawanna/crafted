// Package config reads the server's settings from environment variables once,
// at startup, so a missing one stops the process instead of failing a request.
package config

import (
	"errors"
	"fmt"
	"net/url"
	"strconv"
)

// Config is every setting the server needs.
type Config struct {
	Port        int
	PostgresURL string
	PoolMax     int

	// FirebaseProjectID is the audience of every user token.
	FirebaseProjectID string
	// EmulatorHost is set only for local work against the Auth Emulator, whose
	// tokens are unsigned.
	EmulatorHost string
	// FirebaseServiceAccount is the account in the Firebase project this server
	// acts as to sign tokens and store claims. Not needed with a key file
	// (GOOGLE_APPLICATION_CREDENTIALS) or the emulator.
	FirebaseServiceAccount string
	// GatewayAudience and GatewayServiceAccount are set only behind API Gateway.
	GatewayAudience       string
	GatewayServiceAccount string

	// TrustedOrigins may call the API from a browser.
	TrustedOrigins []string
}

// BehindGateway reports whether requests arrive through API Gateway, which has
// already checked the user's token (see auth.Gateway).
func (c Config) BehindGateway() bool { return c.GatewayAudience != "" }

// Load reads settings through getenv. main passes os.Getenv; a test passes its
// own function, so tests never change the real environment.
func Load(getenv func(string) string) (Config, error) {
	c := Config{
		PostgresURL:            getenv("POSTGRES_URL"),
		FirebaseProjectID:      getenv("FIREBASE_PROJECT_ID"),
		EmulatorHost:           getenv("FIREBASE_AUTH_EMULATOR_HOST"),
		FirebaseServiceAccount: getenv("FIREBASE_SERVICE_ACCOUNT_EMAIL"),
		GatewayAudience:        getenv("GATEWAY_BACKEND_AUDIENCE"),
		GatewayServiceAccount:  getenv("GATEWAY_SERVICE_ACCOUNT_EMAIL"),
	}
	// errs starts as a nil slice; append works on nil and allocates on first
	// use. Collecting every problem means one restart fixes them all.
	var errs []error
	c.Port, errs = intSetting(getenv, "PORT", 5050, errs)
	c.PoolMax, errs = intSetting(getenv, "POSTGRES_POOL_MAX", 2, errs)
	if c.PostgresURL == "" {
		errs = append(errs, errors.New("POSTGRES_URL is required"))
	}
	if c.FirebaseProjectID == "" {
		errs = append(errs, errors.New("FIREBASE_PROJECT_ID is required"))
	}
	if (c.GatewayAudience == "") != (c.GatewayServiceAccount == "") {
		errs = append(errs, errors.New("set both GATEWAY_BACKEND_AUDIENCE and GATEWAY_SERVICE_ACCOUNT_EMAIL, or neither"))
	}
	// Emulator tokens are unsigned: anyone can write one. Production always
	// has the gateway settings, so refusing the pair keeps it out of there.
	if c.EmulatorHost != "" && c.BehindGateway() {
		errs = append(errs, errors.New("FIREBASE_AUTH_EMULATOR_HOST cannot be used behind the gateway"))
	}
	c.TrustedOrigins, errs = origins(getenv, errs)
	return c, errors.Join(errs...) // nil when errs is empty
}

func intSetting(getenv func(string) string, name string, fallback int, errs []error) (int, []error) {
	raw := getenv(name)
	if raw == "" {
		return fallback, errs
	}
	value, err := strconv.Atoi(raw)
	if err != nil || value < 1 {
		return fallback, append(errs, fmt.Errorf("%s must be a positive whole number", name))
	}
	return value, errs
}

// origins reduces FRONTEND_URL and SERVER_URL to scheme://host, the form a
// browser sends in its Origin header.
func origins(getenv func(string) string, errs []error) ([]string, []error) {
	var list []string
	for _, name := range []string{"FRONTEND_URL", "SERVER_URL"} {
		raw := getenv(name)
		if raw == "" {
			continue
		}
		parsed, err := url.Parse(raw)
		if err != nil || parsed.Scheme == "" || parsed.Host == "" {
			errs = append(errs, fmt.Errorf("%s must be a full URL", name))
			continue
		}
		list = append(list, parsed.Scheme+"://"+parsed.Host)
	}
	return list, errs
}
