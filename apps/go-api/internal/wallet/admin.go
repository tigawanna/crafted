package wallet

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"math"
	"time"

	"github.com/google/uuid"
	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/claims"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
)

// Owner is who a wallet belongs to.
type Owner struct {
	ID        string    `db:"id" json:"id"`
	Name      string    `db:"name" json:"name"`
	Email     string    `db:"email" json:"email"`
	Role      *string   `db:"role" json:"role"`
	Banned    *bool     `db:"banned" json:"banned"`
	CreatedAt time.Time `db:"created_at" json:"createdAt"`
}

// Owned is a wallet with its owner, for the admin page.
type Owned struct {
	User   Owner               `json:"user"`
	Wallet models.CreditWallet `json:"wallet"`
}

// Find reads anyone's wallet. Looking does not hand out this month's credits;
// a user without a wallet is shown an empty one.
func (s Service) Find(ctx context.Context, userID string) (Owned, error) {
	db := s.DB.WithContext(ctx)
	var found Owned
	user := models.UserCols
	err := db.Select(user.ID, user.Name, user.Email, user.Role, user.Banned, user.CreatedAt).
		From(models.User{}.TableName()).Where(dbx.HashExp{user.ID: userID}).One(&found.User)
	if errors.Is(err, sql.ErrNoRows) {
		return Owned{}, problem.NotFound("User not found")
	}
	if err != nil {
		return Owned{}, fmt.Errorf("find wallet owner: %w", err)
	}
	err = db.Select().Where(dbx.HashExp{cols.UserID: userID}).One(&found.Wallet)
	if errors.Is(err, sql.ErrNoRows) {
		found.Wallet = models.CreditWallet{UserID: userID, CreatedAt: time.Unix(0, 0), UpdatedAt: time.Unix(0, 0)}
		return found, nil
	}
	return found, err
}

// Correction is an admin's change to one of the two balances.
type Correction struct {
	Bucket string // "monthly" or "bonus"
	Kind   string // "admin_grant" or "admin_adjustment"
	Amount int64
	Reason string
	By     string // the admin's user id
}

// Correct adds the amount to the user's balance and notes who did it and why.
func (s Service) Correct(ctx context.Context, userID string, change Correction) (models.CreditWallet, error) {
	owned, err := s.Find(ctx, userID)
	if err != nil {
		return models.CreditWallet{}, err
	}
	if owned.User.Banned != nil && *owned.User.Banned {
		return models.CreditWallet{}, problem.BadRequest("User is banned")
	}
	var wallet models.CreditWallet
	err = s.DB.WithContext(ctx).TransactionalContext(ctx, nil, func(tx *dbx.Tx) error {
		var err error
		if wallet, err = lock(tx, userID); err != nil {
			return err
		}
		balance := &wallet.BonusBalance // a pointer to the field that changes
		if change.Bucket == "monthly" {
			balance = &wallet.MonthlyBalance
		}
		*balance += change.Amount
		if *balance < 0 {
			return problem.BadRequest("Adjustment would make the " + change.Bucket + " balance negative")
		}
		if *balance > math.MaxInt32 {
			return problem.BadRequest("Adjustment would make the " + change.Bucket + " balance too large")
		}
		_, err = record(tx, entry{
			user: userID, bucket: change.Bucket, kind: change.Kind, amount: change.Amount,
			reason: &change.Reason, by: &change.By, key: "admin:" + uuid.NewString(),
		})
		if err != nil {
			return err
		}
		if err := save(tx, &wallet); err != nil {
			return err
		}
		return claims.Enqueue(tx, userID) // "has credits" may just have changed
	})
	if err != nil {
		return models.CreditWallet{}, err
	}
	s.Claims.Deliver(ctx, userID)
	return wallet, nil
}
