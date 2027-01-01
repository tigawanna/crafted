package wallet

import (
	"context"
	"fmt"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
	"github.com/tigawanna/crafted/apps/go-api/internal/paging"
)

// LedgerPage is one page of a user's credit history, newest first.
type LedgerPage struct {
	Items      []models.CreditLedger `json:"items"`
	Pagination paging.Info           `json:"pagination"`
}

// Ledger reads one page of the user's history.
func (s Service) Ledger(ctx context.Context, userID string, page paging.Request) (LedgerPage, error) {
	db := s.DB.WithContext(ctx)
	mine := dbx.HashExp{ledger.UserID: userID}
	var total int
	if err := db.Select("COUNT(*)").From(models.CreditLedger{}.TableName()).Where(mine).Row(&total); err != nil {
		return LedgerPage{}, fmt.Errorf("count ledger: %w", err)
	}
	result := LedgerPage{Items: []models.CreditLedger{}, Pagination: page.Info(total)}
	err := db.Select().Where(mine).OrderBy(ledger.CreatedAt+" DESC", ledger.ID).
		Limit(page.Limit()).Offset(page.Offset()).All(&result.Items)
	if err != nil {
		return LedgerPage{}, fmt.Errorf("read ledger: %w", err)
	}
	return result, nil
}
