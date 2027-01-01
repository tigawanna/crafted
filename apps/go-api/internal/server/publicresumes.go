package server

import (
	"math"
	"net/http"

	"github.com/tigawanna/crafted/apps/go-api/internal/account"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
	"github.com/tigawanna/crafted/apps/go-api/internal/publicresumes"
)

// maxSourceID is the longest local résumé id Nest accepted.
const maxSourceID = 255

// publicResume serves a shared résumé link. Anyone may call it.
func (s *Server) publicResume(w http.ResponseWriter, r *http.Request) {
	// PathValue reads the {id} part of the route's pattern.
	resume, err := s.published.ByID(r.Context(), r.PathValue("id"))
	respond(w, r, http.StatusOK, resume, err)
}

func (s *Server) myPublicResume(w http.ResponseWriter, r *http.Request, user account.Account) {
	source, err := text("sourceResumeId", r.URL.Query().Get("sourceResumeId"), maxSourceID)
	if err != nil {
		fail(w, r, err)
		return
	}
	resume, err := s.published.Mine(r.Context(), user.ID, source)
	respond(w, r, http.StatusOK, resume, err)
}

func (s *Server) publishResume(w http.ResponseWriter, r *http.Request, user account.Account) {
	draft, err := readBody[publicresumes.Draft](w, r)
	if err == nil {
		draft.SourceResumeID, err = text("sourceResumeId", draft.SourceResumeID, maxSourceID)
	}
	if err == nil {
		draft.Title, err = text("title", draft.Title, 300)
	}
	if err != nil {
		fail(w, r, err)
		return
	}
	resume, err := s.published.Publish(r.Context(), user.ID, draft)
	respond(w, r, http.StatusCreated, resume, err)
}

func (s *Server) unpublishResume(w http.ResponseWriter, r *http.Request, user account.Account) {
	body, err := readBody[struct {
		SourceResumeID string `json:"sourceResumeId"`
	}](w, r)
	if err == nil {
		body.SourceResumeID, err = text("sourceResumeId", body.SourceResumeID, maxSourceID)
	}
	if err != nil {
		fail(w, r, err)
		return
	}
	removed, err := s.published.UnpublishMine(r.Context(), user.ID, body.SourceResumeID)
	respond(w, r, http.StatusOK, success{removed}, err)
}

func (s *Server) listPublicResumes(w http.ResponseWriter, r *http.Request, _ account.Account) {
	query := r.URL.Query()
	limit, err := whole(query, "limit", 20, 1, 100)
	if err != nil {
		fail(w, r, err)
		return
	}
	offset, err := whole(query, "offset", 0, 0, math.MaxInt32)
	if err != nil {
		fail(w, r, err)
		return
	}
	keyword := query.Get("keyword")
	if len(keyword) > maxSearch {
		fail(w, r, problem.BadRequest("keyword is too long"))
		return
	}
	page, err := s.published.List(r.Context(), keyword, limit, offset)
	respond(w, r, http.StatusOK, page, err)
}

func (s *Server) renamePublicResume(w http.ResponseWriter, r *http.Request, user account.Account) {
	body, err := readBody[struct {
		Title string `json:"title"`
	}](w, r)
	if err == nil {
		body.Title, err = text("title", body.Title, 300)
	}
	if err != nil {
		fail(w, r, err)
		return
	}
	id := r.PathValue("id")
	item, err := audited(r, user, "public-resume.rename", map[string]any{"id": id, "title": body.Title},
		func() (publicresumes.Item, error) { return s.published.Rename(r.Context(), id, body.Title) })
	respond(w, r, http.StatusOK, item, err)
}

func (s *Server) unpublishAnyResume(w http.ResponseWriter, r *http.Request, user account.Account) {
	id := r.PathValue("id")
	removed, err := audited(r, user, "public-resume.unpublish", map[string]any{"id": id},
		func() (bool, error) { return s.published.Unpublish(r.Context(), id) })
	respond(w, r, http.StatusOK, success{removed}, err)
}

type success struct {
	Success bool `json:"success"`
}
