package server

import (
	"net/http"

	"github.com/tigawanna/crafted/apps/go-api/internal/account"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
	"github.com/tigawanna/crafted/apps/go-api/internal/wallet"
)

func (s *Server) adminWallet(w http.ResponseWriter, r *http.Request, _ account.Account) {
	owned, err := s.wallet.Find(r.Context(), r.PathValue("userId"))
	respond(w, r, http.StatusOK, owned, err)
}

func (s *Server) adminLedger(w http.ResponseWriter, r *http.Request, _ account.Account) {
	page, err := pageRequest(r)
	if err != nil {
		fail(w, r, err)
		return
	}
	ledger, err := s.wallet.Ledger(r.Context(), r.PathValue("userId"), page)
	respond(w, r, http.StatusOK, ledger, err)
}

// walletInput is the body of both wallet changes; a grant has no bucket.
type walletInput struct {
	Bucket string `json:"bucket"`
	Amount int64  `json:"amount"`
	Reason string `json:"reason"`
}

// grantCredits only ever adds, and only bonus credits.
func (s *Server) grantCredits(w http.ResponseWriter, r *http.Request, user account.Account) {
	body, err := readBody[walletInput](w, r)
	if err == nil && (body.Amount < 1 || body.Amount > 10_000) {
		err = problem.BadRequest("amount must be a whole number from 1 to 10000")
	}
	s.correctWallet(w, r, user, "credits.admin-grant", err,
		wallet.Correction{Bucket: "bonus", Kind: "admin_grant", Amount: body.Amount, Reason: body.Reason})
}

// adjustCredits corrects either balance, up or down.
func (s *Server) adjustCredits(w http.ResponseWriter, r *http.Request, user account.Account) {
	body, err := readBody[walletInput](w, r)
	if err == nil && body.Bucket != "monthly" && body.Bucket != "bonus" {
		err = problem.BadRequest("bucket must be monthly or bonus")
	}
	const most = 1_000_000 // far more than anyone needs, and safe to add up
	if err == nil && (body.Amount == 0 || body.Amount > most || body.Amount < -most) {
		err = problem.BadRequest("amount must be a whole number other than 0")
	}
	s.correctWallet(w, r, user, "credits.admin-adjust", err,
		wallet.Correction{Bucket: body.Bucket, Kind: "admin_adjustment", Amount: body.Amount, Reason: body.Reason})
}

func (s *Server) correctWallet(w http.ResponseWriter, r *http.Request, user account.Account, action string, err error, change wallet.Correction) {
	if err == nil {
		change.Reason, err = text("reason", change.Reason, 500)
	}
	if err != nil {
		fail(w, r, err)
		return
	}
	change.By = user.ID
	target := r.PathValue("userId")
	input := map[string]any{"userId": target, "bucket": change.Bucket, "amount": change.Amount, "reason": change.Reason}
	changed, err := audited(r, user, action, input,
		func() (models.CreditWallet, error) { return s.wallet.Correct(r.Context(), target, change) })
	respond(w, r, http.StatusOK, map[string]any{"wallet": changed}, err)
}
