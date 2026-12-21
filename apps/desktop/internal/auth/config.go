// Package auth signs the desktop app in to the user's CraVfted (Firebase)
// account through the system browser, using the Nest PKCE handoff
// (docs/desktop.md, Sign-in). It works against API Gateway or Nest directly:
// APIBaseURL is whichever the deployment target injects.
package auth

import (
	"os"
	"strings"
)

// Build-time defaults. Override per target with
//
//	-ldflags "-X github.com/tigawanna/crafted/apps/desktop/internal/auth.apiBaseURL=https://..."
//
// Values are public: the Firebase web API key ships in the web bundle too.
var (
	apiBaseURL     = "http://localhost:5040"
	webBaseURL     = "http://localhost:3040"
	firebaseAPIKey = "AIzaSyAZLxAZ7IOMmu6FC66-KaQICaelWikyoL4"
	callbackScheme = "cravfted-dev"
)

// Config is resolved once at startup from build defaults and env overrides.
type Config struct {
	// APIBaseURL is the API Gateway URL or the Nest URL; paths are identical.
	APIBaseURL string
	// WebBaseURL serves /auth/desktop.
	WebBaseURL     string
	FirebaseAPIKey string
	// EmulatorHost (host:port) routes Firebase REST calls to the Auth emulator.
	EmulatorHost string
	// Scheme is the registered deep-link scheme (cravfted or cravfted-dev).
	Scheme string
	// ForceLoopback skips deep links for devices where they misbehave.
	ForceLoopback bool
	// DevServer is set during `wails3 dev`, where the scheme is not registered.
	DevServer bool
}

// LoadConfig applies env overrides on top of the build-time defaults.
func LoadConfig() Config {
	return Config{
		APIBaseURL:     trimSlash(envOr("CRAVFTED_API_URL", apiBaseURL)),
		WebBaseURL:     trimSlash(envOr("CRAVFTED_WEB_URL", webBaseURL)),
		FirebaseAPIKey: envOr("CRAVFTED_FIREBASE_API_KEY", firebaseAPIKey),
		EmulatorHost:   os.Getenv("FIREBASE_AUTH_EMULATOR_HOST"),
		Scheme:         envOr("CRAVFTED_CALLBACK_SCHEME", callbackScheme),
		ForceLoopback:  os.Getenv("CRAVFTED_AUTH_LOOPBACK") == "1",
		DevServer:      os.Getenv("FRONTEND_DEVSERVER_URL") != "",
	}
}

// DeepLinksUsable reports whether the OS will route the scheme to this app.
// When false, sign-in uses the RFC 8252 loopback callback instead.
func (c Config) DeepLinksUsable() bool {
	if c.ForceLoopback || c.DevServer {
		return false
	}
	return schemeRegistered(c.Scheme)
}

// DeepLinkRedirect is the custom-scheme callback Nest allows.
func (c Config) DeepLinkRedirect() string {
	return c.Scheme + "://auth/callback"
}

func envOr(name, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(name)); value != "" {
		return value
	}
	return fallback
}

func trimSlash(value string) string {
	return strings.TrimRight(value, "/")
}
