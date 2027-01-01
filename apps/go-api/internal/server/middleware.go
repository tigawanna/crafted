package server

import (
	"log/slog"
	"net/http"
	"slices"
	"time"
)

// A middleware takes a handler and returns another that does something before
// or after calling it.

// allowOrigins tells browsers which web apps may read our answers (CORS), and
// answers the OPTIONS request a browser sends ahead of the real one.
func allowOrigins(origins []string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		header := w.Header()
		// The answer depends on Origin, so caches must keep them apart.
		header.Add("Vary", "Origin")
		origin := r.Header.Get("Origin")
		if slices.Contains(origins, origin) {
			header.Set("Access-Control-Allow-Origin", origin)
			header.Set("Access-Control-Allow-Credentials", "true")
		}
		if r.Method != http.MethodOptions {
			next.ServeHTTP(w, r)
			return
		}
		header.Set("Access-Control-Allow-Methods", "GET,HEAD,POST,PATCH,DELETE,OPTIONS")
		header.Set("Access-Control-Allow-Headers", "Authorization,Content-Type,Accept,X-Requested-With,X-Firebase-AppCheck,X-Run-Id")
		// Browsers may reuse this answer for two hours (Chrome's maximum), so
		// later syncs skip the extra request.
		header.Set("Access-Control-Max-Age", "7200")
		w.WriteHeader(http.StatusNoContent)
	})
}

// statusRecorder remembers the status code. Embedding ResponseWriter gives it
// every method of the original; only WriteHeader is replaced.
type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (s *statusRecorder) WriteHeader(status int) {
	s.status = status
	s.ResponseWriter.WriteHeader(status)
}

// logRequests writes one line per API request. Cloud Run probes are skipped.
func logRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/health" || r.URL.Path == "/ready" {
			next.ServeHTTP(w, r)
			return
		}
		started := time.Now()
		recorder := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(recorder, r)
		slog.InfoContext(r.Context(), "request",
			"method", r.Method,
			"path", r.URL.Path,
			"status", recorder.status,
			"ms", time.Since(started).Milliseconds(),
		)
	})
}
