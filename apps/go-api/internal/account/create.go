package account

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/auth"
	"github.com/tigawanna/crafted/apps/go-api/internal/database"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
)

// create adds the user row and its Firebase mapping together.
func (s Service) create(ctx context.Context, identity auth.Identity) (Account, error) {
	email := strings.ToLower(strings.TrimSpace(identity.Email))
	if email == "" {
		return Account{}, ErrEmailRequired
	}
	name := strings.TrimSpace(identity.Name)
	if name == "" {
		name, _, _ = strings.Cut(email, "@")
	}
	db := s.DB.WithContext(ctx)

	// Transactional commits when the function returns nil and rolls back when
	// it returns an error, so there is never a user without a mapping.
	err := db.TransactionalContext(ctx, nil, func(tx *dbx.Tx) error {
		userID := uuid.NewString()
		if _, err := tx.Insert(models.User{}.TableName(), dbx.Params{
			models.UserCols.ID:            userID,
			models.UserCols.Name:          name,
			models.UserCols.Email:         email,
			models.UserCols.EmailVerified: identity.EmailVerified,
			models.UserCols.Role:          "user",
		}).Execute(); err != nil {
			return err
		}
		_, err := tx.Insert(models.AuthIdentity{}.TableName(), dbx.Params{
			models.AuthIdentityCols.ID:       uuid.NewString(),
			models.AuthIdentityCols.Provider: provider,
			models.AuthIdentityCols.Subject:  identity.UID,
			models.AuthIdentityCols.UserID:   userID,
		}).Execute()
		return err
	})
	if err != nil && !database.IsUniqueViolation(err) {
		return Account{}, fmt.Errorf("create account: %w", err)
	}

	// A duplicate means one of two things. Either another request from this
	// user just created the account, and it is there now, or the email already
	// belongs to someone else's sign-in, which is never linked automatically.
	account, findErr := find(db, identity.UID)
	if findErr != nil && err != nil {
		return Account{}, ErrLinkRequired
	}
	if findErr != nil {
		return Account{}, fmt.Errorf("find created account: %w", findErr)
	}
	return account, nil
}
