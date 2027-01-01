// Package server is the HTTP layer: routes, who may call them, and turning
// results into JSON. The work itself is in the packages next to this one.
package server

import (
	"context"
	"net/http"
	"time"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/account"
	"github.com/tigawanna/crafted/apps/go-api/internal/admin"
	"github.com/tigawanna/crafted/apps/go-api/internal/auth"
	"github.com/tigawanna/crafted/apps/go-api/internal/claims"
	"github.com/tigawanna/crafted/apps/go-api/internal/events"
	"github.com/tigawanna/crafted/apps/go-api/internal/handoff"
	"github.com/tigawanna/crafted/apps/go-api/internal/publicresumes"
	"github.com/tigawanna/crafted/apps/go-api/internal/waitlist"
	"github.com/tigawanna/crafted/apps/go-api/internal/wallet"
)

// Requests per minute to one route, by one user (or one address, on public
// routes). A route can set its own number in routes.go.
const requestsPerMinute = 100

// Server holds what the handlers share. Handlers run at the same time in
// separate goroutines; everything here is either read-only or, like dbx.DB
// and the limiters the routes hold, safe to use from many at once.
type Server struct {
	db       *dbx.DB
	auth     auth.Authenticator
	accounts account.Service
	log      events.Log

	admin     admin.Store
	claims    claims.Service
	handoff   handoff.Service
	published publicresumes.Store
	waitlist  waitlist.Service
	wallet    wallet.Service
}

// Firebase is what the server changes in Firebase. An interface can be built
// from others: this one has the methods of both.
type Firebase interface {
	claims.Firebase
	handoff.Signer
}

// Options is everything the server is built from.
type Options struct {
	DB       *dbx.DB
	Auth     auth.Authenticator
	Firebase Firebase
	// Origins are the web apps allowed to call the server.
	Origins []string
	// Production refuses what only development builds may do.
	Production bool
}

// New builds the HTTP handler.
func New(options Options) (http.Handler, error) {
	db, origins := options.DB, options.Origins
	projection := claims.Service{DB: db, Firebase: options.Firebase}
	s := &Server{
		db:       db,
		auth:     options.Auth,
		accounts: account.Service{DB: db},
		log:      events.Log{DB: db},

		admin:     admin.Store{DB: db},
		claims:    projection,
		handoff:   handoff.Service{DB: db, Signer: options.Firebase, Production: options.Production},
		published: publicresumes.Store{DB: db},
		waitlist:  waitlist.Service{DB: db, Claims: projection},
		wallet:    wallet.Service{DB: db, Claims: projection},
	}

	// Since Go 1.22 the standard router matches the method and path together,
	// and answers 405 by itself for a known path with another method.
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", s.health)
	mux.HandleFunc("GET /ready", s.ready)
	for _, route := range s.routes() {
		mux.HandleFunc(route.pattern, s.handler(route))
	}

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
