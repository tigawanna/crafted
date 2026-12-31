// Package wallet keeps each user's credits: a monthly allowance that does not
// carry over, and bonus credits an admin hands out. Nothing spends them yet.
//
// credit_ledger lists every change and is never edited. credit_wallet holds the
// current totals, so reading a balance does not add up the whole ledger.
package wallet

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/sync/internal/claims"
	"github.com/tigawanna/crafted/apps/sync/internal/models"
)

// Policy is the set of amounts. The web app shows it next to the balance.
type Policy struct {
	MonthlyCredits  int64 `json:"monthlyCredits"`
	ResumeCost      int64 `json:"resumeCost"`
	RequireWaitlist bool  `json:"requireWaitlist"`
}

// policy must match CREDIT_POLICY in packages/isomorphic/src/credits-policy.ts.
var policy = Policy{MonthlyCredits: 20, ResumeCost: 1}

var (
	cols   = models.CreditWalletCols
	ledger = models.CreditLedgerCols
)

// Service reads and changes wallets.
type Service struct {
	DB     *dbx.DB
	Claims claims.Service
}

// Balance is what "how many credits do I have?" answers.
type Balance struct {
	Monthly   int64     `json:"monthly"`
	Bonus     int64     `json:"bonus"`
	Available int64     `json:"available"`
	ResetsAt  time.Time `json:"resetsAt"`
}

// Overview is Balance with everything the credits page shows. Embedding Balance
// also puts its fields at the top level of the JSON.
type Overview struct {
	Balance
	MonthlyPeriodKey *string `json:"monthlyPeriodKey"`
	WaitlistJoined   bool    `json:"waitlistJoined"`
	Policy           Policy  `json:"policy"`
}

// Period names a UTC month, such as "2026-12".
func Period(at time.Time) string { return at.UTC().Format("2006-01") }

func balanceOf(wallet models.CreditWallet, now time.Time) Balance {
	now = now.UTC()
	return Balance{
		Monthly: wallet.MonthlyBalance, Bonus: wallet.BonusBalance,
		Available: wallet.MonthlyBalance + wallet.BonusBalance,
		// Month 13 is fine: time.Date turns it into January of the next year.
		ResetsAt: time.Date(now.Year(), now.Month()+1, 1, 0, 0, 0, 0, time.UTC),
	}
}

// Balance hands out this month's credits if needed, then reads the totals.
func (s Service) Balance(ctx context.Context, userID string) (Balance, error) {
	wallet, err := s.current(ctx, userID)
	return balanceOf(wallet, time.Now()), err
}

// Overview is Balance plus the policy and the waitlist state.
func (s Service) Overview(ctx context.Context, userID string) (Overview, error) {
	wallet, err := s.current(ctx, userID)
	if err != nil {
		return Overview{}, err
	}
	var joined bool
	err = s.DB.WithContext(ctx).NewQuery(`
		SELECT EXISTS (
			SELECT 1 FROM waitlist_entry w JOIN "user" u ON (w.user_id = u.id OR w.email = u.email)
			WHERE u.id = {:user} AND w.status = 'joined'
		)`).Bind(dbx.Params{"user": userID}).Row(&joined)
	if err != nil {
		return Overview{}, fmt.Errorf("read waitlist state: %w", err)
	}
	return Overview{
		Balance: balanceOf(wallet, time.Now()), MonthlyPeriodKey: wallet.MonthlyPeriodKey,
		WaitlistJoined: joined, Policy: policy,
	}, nil
}

func (s Service) current(ctx context.Context, userID string) (wallet models.CreditWallet, err error) {
	db := s.DB.WithContext(ctx)
	err = db.TransactionalContext(ctx, nil, func(tx *dbx.Tx) error {
		wallet, err = Allocate(tx, userID, time.Now())
		return err
	})
	return wallet, err
}

// Allocate gives the user this month's credits, once, and returns the wallet.
// There is no monthly job: the first visit of the month does it. Leftover
// monthly credits expire at the same moment.
func Allocate(tx *dbx.Tx, userID string, now time.Time) (models.CreditWallet, error) {
	wallet, err := lock(tx, userID)
	if err != nil {
		return wallet, err
	}
	period := Period(now)
	started := wallet.MonthlyPeriodKey != nil && *wallet.MonthlyPeriodKey == period
	if started && wallet.MonthlyBalance > 0 {
		return wallet, nil
	}
	expiring := int64(0)
	if !started {
		expiring = wallet.MonthlyBalance
	}
	if expiring > 0 {
		_, err := record(tx, entry{
			user: userID, bucket: "monthly", kind: "monthly_expiry", amount: -expiring, period: &period,
			key: "monthly-expiry:" + userID + ":" + period,
		})
		if err != nil {
			return wallet, err
		}
	}
	// The unique key is what makes "once a month" true: when the grant is
	// already in the ledger, nothing is added and the balance stays as it is.
	granted, err := record(tx, entry{
		user: userID, bucket: "monthly", kind: "monthly_grant", amount: policy.MonthlyCredits, period: &period,
		key: "monthly-grant:" + userID + ":" + period,
	})
	if err != nil || (started && !granted) {
		return wallet, err
	}
	wallet.MonthlyBalance -= expiring
	if granted {
		wallet.MonthlyBalance += policy.MonthlyCredits
	}
	wallet.MonthlyPeriodKey = &period
	return wallet, save(tx, &wallet)
}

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
