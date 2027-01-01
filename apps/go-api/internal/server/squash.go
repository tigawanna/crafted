package server

import (
	"net/http"
	"time"

	"github.com/tigawanna/crafted/apps/go-api/internal/account"
	"github.com/tigawanna/crafted/apps/go-api/internal/compaction"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
)

// squashBudget ends a run before the Gateway gives up on the request, at 60
// seconds. The weekly job has longer.
const squashBudget = 40 * time.Second

// squash runs compaction from the admin page.
func (s *Server) squash(w http.ResponseWriter, r *http.Request, user account.Account) {
	body, err := readBody[struct {
		UserID      string `json:"userId"`
		RetentionMs int64  `json:"retentionMs"`
		DryRun      bool   `json:"dryRun"`
	}](w, r)
	const longest = 365 * 24 * time.Hour
	switch {
	case err != nil:
	case len(body.UserID) > 64:
		err = problem.BadRequest("userId is too long")
	case body.RetentionMs < 0 || body.RetentionMs > longest.Milliseconds():
		err = problem.BadRequest("retentionMs must be from 0 to one year")
	}
	if err != nil {
		fail(w, r, err)
		return
	}
	options := compaction.Options{
		UserID: body.UserID, DryRun: body.DryRun, TimeBudget: squashBudget,
		Retention: time.Duration(body.RetentionMs) * time.Millisecond,
	}
	input := map[string]any{"userId": body.UserID, "retentionMs": body.RetentionMs, "dryRun": body.DryRun}
	result, err := audited(r, user, "squash-event-log", input,
		func() (compaction.Result, error) { return compaction.Run(r.Context(), s.db, options) })
	respond(w, r, http.StatusOK, result, err)
}
