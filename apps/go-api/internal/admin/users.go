// Package admin answers the admin pages that look across every user: accounts,
// the event log and the database tables. Wallets and the waitlist keep their
// admin side in their own packages.
package admin

import (
	"context"
	"fmt"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
)

// Store reads, and for tables also changes, the whole database. Only admin
// routes may reach it.
type Store struct {
	DB *dbx.DB
}

// millis turns a timestamp column into the number JavaScript's Date takes.
func millis(column string) string {
	return "CAST(EXTRACT(EPOCH FROM " + column + ") * 1000 AS bigint)"
}

// User is one row of the admin user list.
type User struct {
	ID            string  `db:"id" json:"id"`
	Name          string  `db:"name" json:"name"`
	Email         string  `db:"email" json:"email"`
	Role          *string `db:"role" json:"role"`
	EmailVerified bool    `db:"email_verified" json:"emailVerified"`
	Banned        *bool   `db:"banned" json:"banned"`
	CreatedAt     int64   `db:"created_ms" json:"createdAt"`
	Events        int64   `db:"events" json:"events"`
	Resumes       int64   `db:"resumes" json:"resumes"`
}

// Users lists every account by name. The two counts are subqueries, which use
// the indexes on user_id instead of grouping both tables whole.
func (s Store) Users(ctx context.Context) ([]User, error) {
	user := models.UserCols
	count := func(table string) string {
		return "(SELECT COUNT(*) FROM " + table + " t WHERE t.user_id = u.id)"
	}
	users := []User{}
	err := s.DB.WithContext(ctx).Select(
		"u."+user.ID, "u."+user.Name, "u."+user.Email, "u."+user.Role, "u."+user.EmailVerified, "u."+user.Banned,
		millis("u."+user.CreatedAt)+" AS created_ms",
		count(models.SyncEvent{}.TableName())+" AS events",
		count(models.ResumeTable)+" AS resumes",
	).From(models.User{}.TableName() + " u").OrderBy("u." + user.Name).All(&users)
	if err != nil {
		return nil, fmt.Errorf("list users: %w", err)
	}
	return users, nil
}
