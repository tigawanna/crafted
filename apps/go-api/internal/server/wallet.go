package server

import (
	"math"
	"net/http"
	"time"

	"github.com/tigawanna/crafted/apps/go-api/internal/account"
	"github.com/tigawanna/crafted/apps/go-api/internal/paging"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
	"github.com/tigawanna/crafted/apps/go-api/internal/wallet"
)

// premiumOnly puts the premium check in front of a handler.
func premiumOnly(next userHandler) userHandler {
	return func(w http.ResponseWriter, r *http.Request, user account.Account) {
		switch refusal(user) {
		case reasonUnverified:
			writeError(w, http.StatusForbidden, "Verified email required", reasonUnverified)
		case reasonNoPremium:
			writeError(w, http.StatusForbidden, "Premium access required", reasonNoPremium)
		default:
			next(w, r, user)
		}
	}
}

func (s *Server) credits(w http.ResponseWriter, r *http.Request, user account.Account) {
	overview, err := s.wallet.Overview(r.Context(), user.ID)
	respond(w, r, http.StatusOK, overview, err)
}

// checkCredits answers whether an action could be paid for. All cost the same,
// so the action is only checked for being one the app knows.
func (s *Server) checkCredits(w http.ResponseWriter, r *http.Request, user account.Account) {
	body, err := readBody[struct {
		Action string `json:"action"`
	}](w, r)
	if err != nil {
		fail(w, r, err)
		return
	}
	switch body.Action {
	case "create", "clone", "import", "tailor":
	default:
		fail(w, r, problem.BadRequest("action must be create, clone, import or tailor"))
		return
	}
	balance, err := s.wallet.Balance(r.Context(), user.ID)
	respond(w, r, http.StatusOK, balance, err)
}

func (s *Server) creditLedger(w http.ResponseWriter, r *http.Request, user account.Account) {
	page, err := pageRequest(r)
	if err != nil {
		fail(w, r, err)
		return
	}
	ledger, err := s.wallet.Ledger(r.Context(), user.ID, page)
	// An anonymous struct with an embedded page: its fields and periodKey end up
	// side by side in the JSON.
	respond(w, r, http.StatusOK, struct {
		wallet.LedgerPage
		PeriodKey string `json:"periodKey"`
	}{ledger, wallet.Period(time.Now())}, err)
}

// pageRequest reads ?page and ?perPage, which count from 1.
func pageRequest(r *http.Request) (paging.Request, error) {
	page, err := whole(r.URL.Query(), "page", 1, 1, math.MaxInt32)
	if err != nil {
		return paging.Request{}, err
	}
	perPage, err := whole(r.URL.Query(), "perPage", 20, 1, 100)
	return paging.Request{Page: page, PerPage: perPage}, err
}
