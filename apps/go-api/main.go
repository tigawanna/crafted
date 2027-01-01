// Command sync is the backend: sync, sign-in for the desktop app, the waitlist,
// shared résumés, credits and the admin pages. `sync compact` is the weekly job
// that shortens the event log.
//
// It is a small Go program so it can sleep: Cloud Run stops it when nobody is
// using the app and starts it again within milliseconds of the next request.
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

	"github.com/tigawanna/crafted/apps/go-api/internal/auth"
	"github.com/tigawanna/crafted/apps/go-api/internal/compaction"
	"github.com/tigawanna/crafted/apps/go-api/internal/config"
	"github.com/tigawanna/crafted/apps/go-api/internal/database"
	"github.com/tigawanna/crafted/apps/go-api/internal/firebase"
	"github.com/tigawanna/crafted/apps/go-api/internal/server"
)

func main() {
	time.Local = time.UTC // every timestamp in an answer or a log line ends in Z
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))
	// run returns an error instead of exiting, so its deferred cleanup runs:
	// os.Exit skips defer.
	// The weekly job runs this same program as `sync compact`.
	command := run
	if len(os.Args) > 1 && os.Args[1] == "compact" {
		command = compact
	}
	if err := command(); err != nil {
		slog.Error("stopped", "error", err)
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
	slog.Info("go-api listening", "port", settings.Port, "gateway", settings.BehindGateway())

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

// compact shortens the event log once and exits. It needs only the database.
func compact() error {
	options, err := compaction.FromEnv(os.Getenv)
	if err != nil {
		return fmt.Errorf("invalid environment: %w", err)
	}
	db, err := database.Open(os.Getenv("POSTGRES_URL"), 1)
	if err != nil {
		return err
	}
	defer db.Close()
	result, err := compaction.Run(context.Background(), db, options)
	if err != nil {
		return fmt.Errorf("compaction: %w", err)
	}
	slog.Info("event log compacted", "dryRun", options.DryRun, "result", result)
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
