package server

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/tigawanna/crafted/apps/go-api/internal/account"
)

// maxSearch is the longest search text the admin lists accept.
const maxSearch = 500

// audited runs an admin's change and logs who asked for what and how it ended.
// Every admin route that changes something goes through it.
//
// run is a closure: a function literal that uses the handler's variables. T is
// whatever it returns, passed straight back.
func audited[T any](r *http.Request, actor account.Account, action string, input map[string]any, run func() (T, error)) (T, error) {
	started := time.Now()
	result, err := run()
	attributes := []any{
		"action", action,
		"actor", slog.GroupValue(slog.String("id", actor.ID), slog.String("email", actor.Email)),
		"input", input,
		"durationMs", time.Since(started).Milliseconds(),
	}
	if err != nil {
		slog.ErrorContext(r.Context(), "admin action failed", append(attributes, "error", err)...)
		return result, err
	}
	slog.InfoContext(r.Context(), "admin action succeeded", append(attributes, "result", result)...)
	return result, nil
}
