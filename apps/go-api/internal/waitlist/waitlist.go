// Package waitlist collects email addresses of people who want in, and turns a
// place on the list into premium once its owner signs in.
package waitlist

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/claims"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
	"github.com/tigawanna/crafted/apps/go-api/internal/wallet"
)

var cols = models.WaitlistEntryCols

// Service manages the list.
type Service struct {
	DB     *dbx.DB
	Claims claims.Service
}

// Signup is what the public form sends.
type Signup struct {
	Email   string  `json:"email"`
	Name    *string `json:"name"`
	Consent bool    `json:"consent"`
	Source  string  `json:"source"`
	// Website is a field people never see. Only bots fill it in.
	Website string `json:"website"`
}

// emailShape is the pattern the web form checks (Zod's), minus the two rules
// Go's regexp cannot express, which validEmail adds.
var emailShape = regexp.MustCompile(`^[A-Za-z0-9_'+\-.]*[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$`)

func validEmail(email string) bool {
	return len(email) <= 320 && !strings.HasPrefix(email, ".") && !strings.Contains(email, "..") && emailShape.MatchString(email)
}

// joinSQL compares in lower case because a few old rows were stored as typed.
const joinSQL = `
INSERT INTO waitlist_entry (id, email, name, source, consent_at)
SELECT {:id}, {:email}, {:name}, {:source}, now()
WHERE NOT EXISTS (SELECT 1 FROM waitlist_entry WHERE lower(email) = {:email})
ON CONFLICT DO NOTHING`

// Join adds an email address. It says nothing about whether the address was
// already there: anyone can call this, and that would tell them who signed up.
func (s Service) Join(ctx context.Context, signup Signup) error {
	email := strings.ToLower(strings.TrimSpace(signup.Email))
	if signup.Source == "" {
		signup.Source = "landing"
	}
	switch {
	case !validEmail(email):
		return problem.BadRequest("email must be a valid email address")
	case !signup.Consent:
		return problem.BadRequest("consent is required")
	case signup.Source != "landing" && signup.Source != "waitlist-page" && signup.Source != "dashboard":
		return problem.BadRequest("source must be landing, waitlist-page or dashboard")
	case signup.Name != nil && len(*signup.Name) > 500:
		return problem.BadRequest("name is too long")
	case strings.TrimSpace(signup.Website) != "":
		return nil // a bot: pretend it worked
	}
	_, err := s.DB.WithContext(ctx).NewQuery(joinSQL).Bind(dbx.Params{
		"id": uuid.NewString(), "email": email, "name": signup.Name, "source": signup.Source,
	}).Execute()
	if err != nil {
		return fmt.Errorf("join waitlist: %w", err)
	}
	return nil
}

// Claim gives a signed-in user the place waiting under their email address:
// premium, this month's credits, and claims that say so. False when there is no
// such place. Claiming twice is harmless.
//
// Only a verified address counts. Otherwise anyone could take someone else's
// place by signing up with their email.
func (s Service) Claim(ctx context.Context, user models.User) (bool, error) {
	if !user.EmailVerified {
		return false, nil
	}
	claimed := false
	err := s.DB.WithContext(ctx).TransactionalContext(ctx, nil, func(tx *dbx.Tx) error {
		var entry models.WaitlistEntry
		err := tx.NewQuery(`SELECT * FROM waitlist_entry WHERE lower(email) = {:email} AND status = 'joined' LIMIT 1 FOR UPDATE`).
			Bind(dbx.Params{"email": strings.ToLower(strings.TrimSpace(user.Email))}).One(&entry)
		if errors.Is(err, sql.ErrNoRows) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("find waitlist entry: %w", err)
		}
		if entry.UserID != nil && *entry.UserID != user.ID {
			return nil
		}
		if entry.UserID == nil {
			now := time.Now()
			_, err := tx.Update(models.WaitlistEntry{}.TableName(),
				dbx.Params{cols.UserID: user.ID, cols.ClaimedAt: now, cols.UpdatedAt: now},
				dbx.HashExp{cols.ID: entry.ID}).Execute()
			if err != nil {
				return fmt.Errorf("claim waitlist entry: %w", err)
			}
		}
		if err := grantPremium(tx, user.ID); err != nil {
			return err
		}
		if _, err := wallet.Allocate(tx, user.ID, time.Now()); err != nil {
			return err
		}
		claimed = true
		return claims.Enqueue(tx, user.ID)
	})
	if err != nil || !claimed {
		return false, err
	}
	s.Claims.Deliver(ctx, user.ID)
	return true, nil
}

// grantPremium adds the waitlist plan unless the user already has it. The row
// lock Claim holds on the entry keeps two claims from both adding one.
func grantPremium(tx *dbx.Tx, userID string) error {
	const grant = `
		INSERT INTO user_entitlement (id, user_id, code, tier, status, source)
		SELECT {:id}, {:user}, 'premium', 'pro', 'active', 'waitlist'
		WHERE NOT EXISTS (
			SELECT 1 FROM user_entitlement
			WHERE user_id = {:user} AND code = 'premium' AND source = 'waitlist' AND status = 'active'
		)`
	_, err := tx.NewQuery(grant).Bind(dbx.Params{"id": uuid.NewString(), "user": userID}).Execute()
	if err != nil {
		return fmt.Errorf("grant waitlist premium: %w", err)
	}
	return nil
}
