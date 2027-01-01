package server

import (
	"net/http"

	"github.com/tigawanna/crafted/apps/go-api/internal/account"
	"github.com/tigawanna/crafted/apps/go-api/internal/waitlist"
)

func (s *Server) joinWaitlist(w http.ResponseWriter, r *http.Request) {
	signup, err := readBody[waitlist.Signup](w, r)
	if err == nil {
		err = s.waitlist.Join(r.Context(), signup)
	}
	respond(w, r, http.StatusOK, map[string]bool{"joined": true}, err)
}

func (s *Server) claimWaitlist(w http.ResponseWriter, r *http.Request, user account.Account) {
	claimed, err := s.waitlist.Claim(r.Context(), user.User)
	respond(w, r, http.StatusOK, map[string]bool{"claimed": claimed}, err)
}
