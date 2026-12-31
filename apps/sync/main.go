// Command sync is the backend's sync server. Devices push and pull their edits
// through it, and it answers how many résumés a user may still add. Everything
// else (sign-up, waitlist, public résumés, compaction) is apps/nest.
//
// It is a small Go program so it can sleep: Cloud Run stops it when nobody is
// syncing and starts it again within milliseconds of the next request.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/tigawanna/crafted/apps/sync/internal/auth"
	"github.com/tigawanna/crafted/apps/sync/internal/config"
	"github.com/tigawanna/crafted/apps/sync/internal/database"
	"github.com/tigawanna/crafted/apps/sync/internal/firebase"
	"github.com/tigawanna/crafted/apps/sync/internal/server"
)

func main() {
	time.Local = time.UTC // every timestamp in an answer or a log line ends in Z
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))
	// run returns an error instead of exiting, so its deferred cleanup runs:
	// os.Exit skips defer.
	if err := run(); err != nil {
		slog.Error("sync server stopped", "error", err)
		os.Exit(1)
	}
}

func run() error {
	settings, err := config.Load(os.Getenv)
	if err != nil {
		return fmt.Errorf("invalid environment: %w", err)
	}
	db, err := database.Open(settings.PostgresURL, settings.PoolMax)
	if err != nil {
		return err
	}
	defer db.Close()

	handler, err := server.New(server.Options{
		DB:         db,
		Auth:       authenticator(settings),
		Firebase:   firebase.New(settings.FirebaseProjectID, settings.EmulatorHost, settings.FirebaseServiceAccount),
		Origins:    settings.TrustedOrigins,
		Production: settings.BehindGateway(),
	})
	if err != nil {
		return err
	}
	httpServer := &http.Server{
		Addr:              fmt.Sprintf(":%d", settings.Port),
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
	}

	// ctx is cancelled when Cloud Run asks us to stop (SIGTERM) or on Ctrl+C.
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, syscall.SIGINT)
	defer stop()

	// ListenAndServe blocks until the server closes, so it runs in its own
	// goroutine and reports how it ended through a channel. The channel has
	// room for one value: the goroutine can always leave its result and finish,
	// even if run has already returned and nobody is reading.
	failed := make(chan error, 1)
	go func() { failed <- httpServer.ListenAndServe() }()
	slog.Info("sync server listening", "port", settings.Port, "gateway", settings.BehindGateway())

	// select waits for whichever happens first.
	select {
	case err := <-failed:
		return err // for example, the port is taken
	case <-ctx.Done():
	}

	// Shutdown stops taking new requests and waits for running ones to finish,
	// so no push is cut off halfway. Cloud Run kills the process 10 seconds
	// after asking, so give up a little earlier.
	shutdown, cancel := context.WithTimeout(context.Background(), 9*time.Second)
	defer cancel()
	if err := httpServer.Shutdown(shutdown); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return fmt.Errorf("shutdown: %w", err)
	}
	return nil
}

// authenticator picks how callers are identified: through API Gateway in
// production, or directly from their Firebase token in local development.
func authenticator(settings config.Config) auth.Authenticator {
	if settings.BehindGateway() {
		return auth.Gateway{
			ProjectID:      settings.FirebaseProjectID,
			Audience:       settings.GatewayAudience,
			ServiceAccount: settings.GatewayServiceAccount,
			Keys:           auth.NewKeySet(auth.GoogleKeysURL),
		}
	}
	return auth.Firebase{
		ProjectID: settings.FirebaseProjectID,
		Keys:      auth.NewKeySet(auth.FirebaseKeysURL),
		Emulator:  settings.EmulatorHost != "",
	}
}
