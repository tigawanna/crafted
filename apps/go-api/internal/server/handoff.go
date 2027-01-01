package server

import (
	"net/http"

	"github.com/tigawanna/crafted/apps/go-api/internal/account"
)

// maxRedirect is the longest desktop callback address accepted.
const maxRedirect = 200

// desktopCode gives the signed-in web app a one-time code for the desktop app.
func (s *Server) desktopCode(w http.ResponseWriter, r *http.Request, user account.Account) {
	body, err := readBody[struct {
		CodeChallenge string `json:"codeChallenge"`
		RedirectURI   string `json:"redirectUri"`
	}](w, r)
	if err == nil {
		body.RedirectURI, err = text("redirectUri", body.RedirectURI, maxRedirect)
	}
	if err != nil {
		fail(w, r, err)
		return
	}
	code, err := s.handoff.Create(r.Context(), user.ID, body.CodeChallenge, body.RedirectURI)
	respond(w, r, http.StatusOK, code, err)
}

// desktopToken is public: the desktop app is not signed in yet. The code and
// its verifier are the proof.
func (s *Server) desktopToken(w http.ResponseWriter, r *http.Request) {
	body, err := readBody[struct {
		Code         string `json:"code"`
		CodeVerifier string `json:"codeVerifier"`
		RedirectURI  string `json:"redirectUri"`
	}](w, r)
	if err == nil {
		body.RedirectURI, err = text("redirectUri", body.RedirectURI, maxRedirect)
	}
	if err != nil {
		fail(w, r, err)
		return
	}
	token, err := s.handoff.Redeem(r.Context(), body.Code, body.CodeVerifier, body.RedirectURI)
	respond(w, r, http.StatusOK, map[string]string{"customToken": token}, err)
}
