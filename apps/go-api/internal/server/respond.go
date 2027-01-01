package server

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"github.com/tigawanna/crafted/apps/go-api/internal/database"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
)

// errorBody is ApiErrorDto in api/openapi.yaml, which the clients read.
type errorBody struct {
	StatusCode int    `json:"statusCode"`
	Message    string `json:"message"`
	Code       string `json:"code,omitempty"`
}

func writeError(w http.ResponseWriter, status int, message, code string) {
	writeJSON(w, status, errorBody{StatusCode: status, Message: message, Code: code})
}

// respond writes a result, or the error that came instead of it.
func respond(w http.ResponseWriter, r *http.Request, status int, body any, err error) {
	if err != nil {
		fail(w, r, err)
		return
	}
	writeJSON(w, status, body)
}

// fail answers with the problem the caller caused, or with a plain 500 for
// anything else.
func fail(w http.ResponseWriter, r *http.Request, err error) {
	var known *problem.Error
	if errors.As(err, &known) {
		writeError(w, known.Status, known.Message, known.Code)
		return
	}
	// Checked here, once, because any id, search or title can contain it.
	if database.IsBadText(err) {
		writeError(w, http.StatusBadRequest, "The request contains characters that cannot be stored", "")
		return
	}
	serverError(w, r, err)
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	// The status line is already sent, so a failure here (usually the client
	// hanging up) can only be logged.
	if err := json.NewEncoder(w).Encode(body); err != nil {
		slog.Warn("write response", "error", err)
	}
}

// serverError logs the real reason and tells the client nothing about it.
func serverError(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, context.Canceled) {
		return // the client hung up; there is nobody to answer
	}
	slog.ErrorContext(r.Context(), "request failed", "path", r.URL.Path, "error", err)
	writeError(w, http.StatusInternalServerError, "Internal server error", "")
}
