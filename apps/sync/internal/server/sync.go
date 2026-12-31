package server

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"github.com/tigawanna/crafted/apps/sync/internal/account"
	"github.com/tigawanna/crafted/apps/sync/internal/events"
	"github.com/tigawanna/crafted/apps/sync/internal/resumes"
	"github.com/tigawanna/crafted/apps/sync/internal/stats"
)

// maxBody matches Nest. Clients split a batch in half when they get a 413.
const maxBody = 1 << 20 // 1 MiB

// Reasons a user may not sync. The clients have a sentence for each.
const (
	reasonUnverified = "EMAIL_UNVERIFIED"
	reasonNoPremium  = "PREMIUM_REQUIRED"
)

// accessResponse answers "may I sync, and how many résumés do I have left?".
// Pointers, so an absent value is sent as null.
type accessResponse struct {
	Allowed bool           `json:"allowed"`
	Reason  *string        `json:"reason"`
	Resumes *resumes.Usage `json:"resumes"`
}

// refusal returns why the user may not sync, or "" when they may.
func refusal(user account.Account) string {
	if !user.EmailVerified {
		return reasonUnverified
	}
	if !user.Premium {
		return reasonNoPremium
	}
	return ""
}

// access is the check clients make before each sync, and the credit balance.
func (s *Server) access(w http.ResponseWriter, r *http.Request, user account.Account) {
	if reason := refusal(user); reason != "" {
		writeJSON(w, http.StatusOK, accessResponse{Reason: &reason})
		return
	}
	live, err := resumes.Live(s.db.WithContext(r.Context()), user.ID)
	if err != nil {
		serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, accessResponse{
		Allowed: true,
		Resumes: &resumes.Usage{Used: len(live), Limit: resumes.LimitFor(user.Tier)},
	})
}

// push stores a batch of edits. It checks access again: the check above is a
// courtesy that saves an upload, and a client could skip it.
func (s *Server) push(w http.ResponseWriter, r *http.Request, user account.Account) {
	switch refusal(user) {
	case reasonUnverified:
		writeError(w, http.StatusForbidden, "Verified email required to sync", reasonUnverified)
		return
	case reasonNoPremium:
		writeError(w, http.StatusForbidden, "Premium access required to sync", reasonNoPremium)
		return
	}
	var batch []events.Event
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBody)).Decode(&batch); err != nil {
		// errors.As needs a pointer to a variable of the type it looks for.
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			writeError(w, http.StatusRequestEntityTooLarge, "Request entity too large", "")
			return
		}
		writeError(w, http.StatusBadRequest, "The body must be a list of events", "")
		return
	}
	if err := events.Validate(batch); err != nil {
		writeError(w, http.StatusBadRequest, err.Error(), "")
		return
	}
	result, err := s.log.Push(r.Context(), user.ID, resumes.LimitFor(user.Tier), batch)
	if err != nil {
		serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, result)
}

// pull stays open without premium: people can always get their own data back.
func (s *Server) pull(w http.ResponseWriter, r *http.Request, user account.Account) {
	var since int64 // zero: from the beginning
	if raw := r.URL.Query().Get("since"); raw != "" {
		parsed, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || parsed < 0 {
			writeError(w, http.StatusBadRequest, "since must be a whole number", "")
			return
		}
		since = parsed
	}
	page, err := s.log.Pull(r.Context(), user.ID, since)
	if err != nil {
		serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, page)
}

func (s *Server) adminStats(w http.ResponseWriter, r *http.Request, user account.Account) {
	if !user.HasRole("admin") {
		writeError(w, http.StatusForbidden, "Admin access required", "")
		return
	}
	totals, err := stats.Read(r.Context(), s.db)
	if err != nil {
		serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, totals)
}
