package server

import (
	"bytes"
	"net/http"

	"github.com/tigawanna/crafted/apps/go-api/internal/account"
	"github.com/tigawanna/crafted/apps/go-api/internal/waitlist"
)

func (s *Server) adminWaitlist(w http.ResponseWriter, r *http.Request, _ account.Account) {
	query := r.URL.Query()
	var filter waitlist.Filter
	var err error
	if filter.Search, err = searchText(query, "q"); err != nil {
		fail(w, r, err)
		return
	}
	if filter.Status, err = choice(query, "status", "joined", "removed"); err != nil {
		fail(w, r, err)
		return
	}
	if filter.HasAccount, err = choice(query, "hasAccount", "true", "false"); err != nil {
		fail(w, r, err)
		return
	}
	page, err := pageRequest(r)
	if err != nil {
		fail(w, r, err)
		return
	}
	entries, err := s.waitlist.List(r.Context(), filter, page)
	respond(w, r, http.StatusOK, entries, err)
}

func (s *Server) adminWaitlistStats(w http.ResponseWriter, r *http.Request, _ account.Account) {
	counts, err := s.waitlist.Stats(r.Context())
	respond(w, r, http.StatusOK, counts, err)
}

// exportWaitlist builds the file in memory first, so that a failure halfway is
// an error and not a file with rows missing.
func (s *Server) exportWaitlist(w http.ResponseWriter, r *http.Request, user account.Account) {
	var file bytes.Buffer
	_, err := audited(r, user, "waitlist.export", nil, func() (int, error) {
		err := s.waitlist.Export(r.Context(), &file)
		return file.Len(), err
	})
	if err != nil {
		fail(w, r, err)
		return
	}
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="waitlist.csv"`)
	w.Write(file.Bytes())
}

func (s *Server) updateWaitlistEntry(w http.ResponseWriter, r *http.Request, user account.Account) {
	change, err := readBody[waitlist.Change](w, r)
	if err != nil {
		fail(w, r, err)
		return
	}
	id := r.PathValue("id")
	entry, err := audited(r, user, "waitlist.admin-update",
		map[string]any{"id": id, "status": change.Status, "userId": string(change.UserID)},
		func() (any, error) { return s.waitlist.Update(r.Context(), id, change) })
	respond(w, r, http.StatusOK, map[string]any{"entry": entry}, err)
}
