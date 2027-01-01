// Package claims copies what Postgres says about a user (premium, waitlist,
// credits, admin) into their Firebase ID token, where the web app reads it to
// decide what to show. Nothing is allowed or refused on the strength of a
// claim: the server always asks Postgres.
//
// Postgres and Firebase cannot change in one transaction. So a change writes
// the wanted claims to the auth_claim_outbox table, in the same transaction as
// the change itself, and Deliver sends them afterwards. If Firebase is down the
// row stays, and the user's next visit tries again.
package claims

import (
	"fmt"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
)

// Claims has the fields of `appClaims` in the web app.
type Claims struct {
	Entitlements     []string `json:"entitlements"`
	Premium          *Premium `json:"premium"`
	Waitlist         bool     `json:"waitlist"`
	CreditsAvailable bool     `json:"creditsAvailable"`
	ClaimVersion     int      `json:"claimVersion"`
	AppRole          *string  `json:"appRole"`
}

// Premium says where the plan came from.
type Premium struct {
	Source string  `json:"source"`
	Tier   *string `json:"tier"`
}

var outbox = models.AuthClaimOutboxCols

// Enqueue works out the user's claims and queues them, as part of tx.
func Enqueue(tx *dbx.Tx, userID string) error {
	// Lock the user's row so two changes at once cannot pick the same version.
	const lock = `SELECT id FROM "user" WHERE id = {:user} FOR UPDATE`
	if _, err := tx.NewQuery(lock).Bind(dbx.Params{"user": userID}).Execute(); err != nil {
		return fmt.Errorf("lock user for claims: %w", err)
	}
	claims, err := derive(tx, userID)
	if err != nil {
		return fmt.Errorf("derive claims: %w", err)
	}
	table := models.AuthClaimOutbox{}.TableName()
	var version int64
	err = tx.Select("COALESCE(MAX(" + outbox.Version + "), 0) + 1 AS next").From(table).
		Where(dbx.HashExp{outbox.UserID: userID}).Row(&version)
	if err != nil {
		return fmt.Errorf("next claims version: %w", err)
	}
	// Only the newest claims matter, so older ones still waiting are dropped.
	_, err = tx.Update(table,
		dbx.Params{outbox.Status: "superseded", outbox.UpdatedAt: dbx.NewExp("now()")},
		dbx.HashExp{outbox.UserID: userID, outbox.Status: []any{"pending", "failed"}}).Execute()
	if err != nil {
		return fmt.Errorf("supersede older claims: %w", err)
	}
	encoded, err := encode(claims)
	if err != nil {
		return err
	}
	_, err = tx.Insert(table, dbx.Params{
		outbox.ID: uuid.NewString(), outbox.UserID: userID, outbox.Version: version, outbox.Claims: encoded,
	}).Execute()
	if err != nil {
		return fmt.Errorf("queue claims: %w", err)
	}
	return nil
}

// derive reads everything the claims depend on in one query.
func derive(tx *dbx.Tx, userID string) (Claims, error) {
	user, plan, entry, wallet := models.UserCols, models.UserEntitlementCols, models.WaitlistEntryCols, models.CreditWalletCols
	var row struct {
		Role     *string `db:"role"`
		Source   *string `db:"source"`
		Tier     *string `db:"tier"`
		Waitlist bool    `db:"waitlist"`
		Credits  int64   `db:"credits"`
	}
	err := tx.Select(
		"u."+user.Role, "e."+plan.Source, "e."+plan.Tier,
		"(w."+entry.ID+" IS NOT NULL) AS waitlist", /* the parentheses stop dbx from quoting it as a name */
		"COALESCE(c."+wallet.MonthlyBalance+" + c."+wallet.BonusBalance+", 0) AS credits",
	).
		From(models.User{}.TableName()+" u").
		LeftJoin(models.UserEntitlement{}.TableName()+" e", dbx.And(
			dbx.NewExp("e."+plan.UserID+" = u."+user.ID),
			dbx.HashExp{"e." + plan.Code: "premium", "e." + plan.Status: "active"},
			dbx.Or(dbx.HashExp{"e." + plan.ExpiresAt: nil}, dbx.NewExp("e."+plan.ExpiresAt+" > now()")),
		)).
		LeftJoin(models.WaitlistEntry{}.TableName()+" w", dbx.And(
			dbx.HashExp{"w." + entry.Status: "joined"},
			dbx.NewExp("(w."+entry.UserID+" = u."+user.ID+" OR w."+entry.Email+" = u."+user.Email+")"),
		)).
		LeftJoin(models.CreditWallet{}.TableName()+" c", dbx.NewExp("c."+wallet.UserID+" = u."+user.ID)).
		Where(dbx.HashExp{"u." + user.ID: userID}).
		OrderBy("e." + plan.StartsAt + " DESC").
		Limit(1).
		One(&row)
	if err != nil {
		return Claims{}, err
	}
	claims := Claims{
		Entitlements: []string{}, Waitlist: row.Waitlist, CreditsAvailable: row.Credits > 0, ClaimVersion: 1,
	}
	if row.Source != nil {
		claims.Entitlements = []string{"premium"}
		claims.Premium = &Premium{Source: *row.Source, Tier: row.Tier}
	}
	if row.Role != nil {
		held := strings.Split(strings.ReplaceAll(*row.Role, " ", ""), ",")
		if admin := "admin"; slices.Contains(held, admin) {
			claims.AppRole = &admin
		}
	}
	return claims, nil
}
