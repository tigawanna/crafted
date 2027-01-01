package wallet

import (
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
)

// lock creates the wallet if there is none and holds its row until the
// transaction ends, so two changes to one balance cannot overwrite each other.
func lock(tx *dbx.Tx, userID string) (models.CreditWallet, error) {
	const create = `INSERT INTO credit_wallet (user_id) VALUES ({:user}) ON CONFLICT DO NOTHING`
	const read = `SELECT * FROM credit_wallet WHERE user_id = {:user} FOR UPDATE`
	var wallet models.CreditWallet
	if _, err := tx.NewQuery(create).Bind(dbx.Params{"user": userID}).Execute(); err != nil {
		return wallet, fmt.Errorf("create wallet: %w", err)
	}
	if err := tx.NewQuery(read).Bind(dbx.Params{"user": userID}).One(&wallet); err != nil {
		return wallet, fmt.Errorf("lock wallet: %w", err)
	}
	return wallet, nil
}

func save(tx *dbx.Tx, wallet *models.CreditWallet) error {
	wallet.UpdatedAt = time.Now()
	_, err := tx.Update(models.CreditWallet{}.TableName(), dbx.Params{
		cols.MonthlyBalance: wallet.MonthlyBalance, cols.BonusBalance: wallet.BonusBalance,
		cols.MonthlyPeriodKey: wallet.MonthlyPeriodKey, cols.UpdatedAt: wallet.UpdatedAt,
	}, dbx.HashExp{cols.UserID: wallet.UserID}).Execute()
	if err != nil {
		return fmt.Errorf("save wallet: %w", err)
	}
	return nil
}

// entry is one line for the ledger.
type entry struct {
	user, bucket, kind, key string
	amount                  int64
	period, reason, by      *string
}

// record adds a ledger line; false when its key is already there.
func record(tx *dbx.Tx, line entry) (bool, error) {
	const insert = `
		INSERT INTO credit_ledger (id, user_id, bucket, type, amount, period_key, reason, created_by_user_id, idempotency_key)
		VALUES ({:id}, {:user}, {:bucket}, {:type}, {:amount}, {:period}, {:reason}, {:by}, {:key})
		ON CONFLICT (idempotency_key) DO NOTHING
		RETURNING id`
	var id string
	err := tx.NewQuery(insert).Bind(dbx.Params{
		"id": uuid.NewString(), "user": line.user, "bucket": line.bucket, "type": line.kind, "amount": line.amount,
		"period": line.period, "reason": line.reason, "by": line.by, "key": line.key,
	}).Row(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("add ledger entry: %w", err)
	}
	return true, nil
}
