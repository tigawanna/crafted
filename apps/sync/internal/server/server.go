// Package server is the HTTP layer: routes, who may call them, and turning
// results into JSON. The work itself is in the events, resumes and stats packages.
package server

import (
	"context"
	"net/http"
	"time"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/sync/internal/account"
	"github.com/tigawanna/crafted/apps/sync/internal/auth"
	"github.com/tigawanna/crafted/apps/sync/internal/events"
)

// Requests per user per minute, the same budget Nest gives.
const requestsPerMinute = 100

// Server holds what the handlers share. Handlers run at the same time in
// separate goroutines; everything here is either read-only or, like dbx.DB
// and the limiter, safe to use from many at once.
type Server struct {
	db       *dbx.DB
	auth     auth.Authenticator
	accounts account.Service
	log      events.Log
	limiter  *limiter
}

// New builds the HTTP handler. origins are the web apps allowed to call it.
func New(db *dbx.DB, authenticator auth.Authenticator, origins []string) (http.Handler, error) {
	s := &Server{
		db:       db,
		auth:     authenticator,
		accounts: account.Service{DB: db},
		log:      events.Log{DB: db},
		limiter:  newLimiter(requestsPerMinute, time.Minute),
	}

	// Since Go 1.22 the standard router matches the method and path together,
	// and answers 405 by itself for a known path with another method.
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", s.health)
	mux.HandleFunc("GET /ready", s.ready)
	mux.HandleFunc("GET /api/sync/access", s.signedIn(s.access))
	mux.HandleFunc("GET /api/sync/events", s.signedIn(s.pull))
	mux.HandleFunc("POST /api/sync/events", s.signedIn(s.push))
	mux.HandleFunc("GET /api/admin/stats", s.signedIn(s.adminStats))

	// Part of the standard library since Go 1.25: refuses writes a browser
	// sends on behalf of another site. Programs without a browser, such as the
	// desktop app, send none of the headers it looks at and pass.
	csrf := http.NewCrossOriginProtection()
	for _, origin := range origins {
		if err := csrf.AddTrustedOrigin(origin); err != nil {
			return nil, err
		}
	}
	csrf.SetDenyHandler(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeError(w, http.StatusForbidden, "Cross-site request rejected", "")
	}))

	// Each wrapper runs before the one inside it: log, then CORS, then CSRF.
	return logRequests(allowOrigins(origins, csrf.Handler(mux))), nil
}

// health only says the process is up; Cloud Run's startup probe calls it.
func (s *Server) health(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// ready also checks the database. The timeout ends the query, through the
// context, if Postgres does not answer.
func (s *Server) ready(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 1500*time.Millisecond)
	defer cancel() // releases the timer; every WithTimeout needs one
	if err := s.db.DB().PingContext(ctx); err != nil {
		writeError(w, http.StatusServiceUnavailable, "database unavailable", "")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}
