// Package account maps a Firebase user to the app's own user row and answers
// what that user may do. Postgres is the source of truth for both.
package account

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/auth"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
)

const (
	provider    = "firebase"
	premiumCode = "premium"
)

var (
	// ErrEmailRequired and ErrLinkRequired are "sentinel" errors: fixed values
	// callers compare against with errors.Is.
	ErrEmailRequired = errors.New("an email address is required to create an application account")
	ErrLinkRequired  = errors.New("this Firebase account must be linked to the existing application account")
)

// Account is the user row plus their active premium entitlement, if any.
type Account struct {
	// Embedding User puts its fields directly on Account (a.Email), and dbx
	// fills them from the same row.
	models.User
	// Premium is false without an active entitlement; Tier says which plan.
	Premium bool    `db:"premium"`
	Tier    *string `db:"tier"`
}

// IsBanned treats a NULL column as not banned.
func (a Account) IsBanned() bool { return a.Banned != nil && *a.Banned }

// HasRole reads the comma-separated role column.
func (a Account) HasRole(role string) bool {
	if a.Role == nil {
		return false
	}
	return slices.ContainsFunc(strings.Split(*a.Role, ","), func(held string) bool {
		return strings.TrimSpace(held) == role
	})
}

// Service resolves accounts.
type Service struct {
	DB *dbx.DB
}

// Resolve returns the app account for a verified identity, creating it on the
// first request, exactly as Nest does (IdentityService.resolveFirebaseIdentity).
func (s Service) Resolve(ctx context.Context, identity auth.Identity) (Account, error) {
	account, err := find(s.DB.WithContext(ctx), identity.UID)
	if errors.Is(err, sql.ErrNoRows) {
		return s.create(ctx, identity)
	}
	if err != nil {
		return Account{}, fmt.Errorf("find account: %w", err)
	}
	if account.EmailVerified == identity.EmailVerified {
		return account, nil
	}
	// The token is newer than our copy: keep the row in step with it.
	_, err = s.DB.WithContext(ctx).Update(models.User{}.TableName(), dbx.Params{
		models.UserCols.EmailVerified: identity.EmailVerified,
		models.UserCols.UpdatedAt:     time.Now(),
	}, dbx.HashExp{models.UserCols.ID: account.ID}).Execute()
	if err != nil {
		return Account{}, fmt.Errorf("update verified email: %w", err)
	}
	account.EmailVerified = identity.EmailVerified
	return account, nil
}

// find loads the user and their newest active premium entitlement in one query.
func find(db dbx.Builder, uid string) (Account, error) {
	identity, user, entitlement := models.AuthIdentityCols, models.UserCols, models.UserEntitlementCols
	var account Account
	err := db.Select("u.*", "(e."+entitlement.ID+" IS NOT NULL) AS premium", "e."+entitlement.Tier).
		From(models.AuthIdentity{}.TableName()+" i").
		InnerJoin(models.User{}.TableName()+" u", dbx.NewExp("u."+user.ID+" = i."+identity.UserID)).
		LeftJoin(models.UserEntitlement{}.TableName()+" e", dbx.And(
			dbx.NewExp("e."+entitlement.UserID+" = u."+user.ID),
			dbx.HashExp{"e." + entitlement.Code: premiumCode, "e." + entitlement.Status: "active"},
			dbx.Or(
				dbx.HashExp{"e." + entitlement.ExpiresAt: nil}, // nil becomes IS NULL
				dbx.NewExp("e."+entitlement.ExpiresAt+" > now()"),
			),
		)).
		Where(dbx.HashExp{"i." + identity.Provider: provider, "i." + identity.Subject: uid}).
		OrderBy("e." + entitlement.StartsAt + " DESC").
		Limit(1).
		One(&account)
	return account, err
}
