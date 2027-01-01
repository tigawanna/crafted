package claims

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
)

// Firebase is the one call this package needs. *firebase.Admin has the method,
// so it fits without saying so; tests pass a fake.
type Firebase interface {
	SetClaims(ctx context.Context, uid string, claims map[string]any) error
}

// Service sends queued claims.
type Service struct {
	DB       *dbx.DB
	Firebase Firebase
}

type delivery struct {
	ID      string          `db:"id"`
	Version int64           `db:"version"`
	Claims  models.JSONText `db:"claims"`
	UID     string          `db:"subject"`
}

// takeSQL picks the user's newest waiting claims and marks them as being sent,
// in one statement, so two requests never both take them. Claims stuck in
// "delivering" for five minutes belong to a server that stopped halfway.
const takeSQL = `
UPDATE auth_claim_outbox o
SET status = 'delivering', attempts = o.attempts + 1, updated_at = now(), available_at = now()
FROM auth_identity i
WHERE o.id = (
	SELECT id FROM auth_claim_outbox
	WHERE user_id = {:user} AND (
		(status IN ('pending', 'failed') AND available_at <= now())
		OR (status = 'delivering' AND available_at < now() - interval '5 minutes')
	)
	ORDER BY version DESC
	LIMIT 1
	FOR UPDATE SKIP LOCKED
)
AND i.user_id = o.user_id AND i.provider = 'firebase'
RETURNING o.id, o.version, o.claims, i.subject`

// failSQL waits longer after each failure: 30 seconds, a minute, up to an hour.
const failSQL = `
UPDATE auth_claim_outbox
SET status = 'failed', last_error = {:error}, updated_at = now(),
	available_at = now() + interval '30 seconds' * power(2, least(attempts - 1, 7))
WHERE id = {:id}`

// Deliver sends the user's waiting claims to Firebase, if there are any. A
// failure is logged and kept for later, never returned: the change the claims
// describe is already saved.
func (s Service) Deliver(ctx context.Context, userID string) {
	if err := s.deliver(ctx, userID); err != nil {
		slog.ErrorContext(ctx, "claims not delivered", "user", userID, "error", err)
	}
}

func (s Service) deliver(ctx context.Context, userID string) error {
	db := s.DB.WithContext(ctx)
	var next delivery
	err := db.NewQuery(takeSQL).Bind(dbx.Params{"user": userID}).One(&next)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("take claims: %w", err)
	}
	if sendErr := s.send(ctx, userID, next); sendErr != nil {
		// The request may be the thing that ended, so note the failure on a
		// context that is not cancelled with it.
		_, err := s.DB.WithContext(context.WithoutCancel(ctx)).NewQuery(failSQL).
			Bind(dbx.Params{"id": next.ID, "error": fmt.Sprintf("%.500s", sendErr)}).Execute()
		return errors.Join(sendErr, err)
	}
	_, err = db.Update(models.AuthClaimOutbox{}.TableName(), dbx.Params{
		outbox.Status: "delivered", outbox.DeliveredAt: dbx.NewExp("now()"),
		outbox.UpdatedAt: dbx.NewExp("now()"), outbox.LastError: nil,
	}, dbx.HashExp{outbox.ID: next.ID}).Execute()
	return err
}

func (s Service) send(ctx context.Context, userID string, next delivery) error {
	if err := s.set(ctx, next.UID, next.Claims); err != nil {
		return err
	}
	// Another request may have delivered newer claims while this one was on its
	// way, and ours just replaced them. Put the newer ones back.
	var newer models.JSONText
	err := s.DB.WithContext(ctx).Select(outbox.Claims).From(models.AuthClaimOutbox{}.TableName()).
		Where(dbx.HashExp{outbox.UserID: userID, outbox.Status: "delivered"}).
		AndWhere(dbx.NewExp(outbox.Version+" > {:version}", dbx.Params{"version": next.Version})).
		OrderBy(outbox.Version + " DESC").Limit(1).Row(&newer)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("look for newer claims: %w", err)
	}
	return s.set(ctx, next.UID, newer)
}

func (s Service) set(ctx context.Context, uid string, raw []byte) error {
	var claims map[string]any
	if err := json.Unmarshal(raw, &claims); err != nil {
		return fmt.Errorf("read queued claims: %w", err)
	}
	return s.Firebase.SetClaims(ctx, uid, claims)
}

func encode(claims Claims) (string, error) {
	encoded, err := json.Marshal(claims)
	if err != nil {
		return "", fmt.Errorf("encode claims: %w", err)
	}
	return string(encoded), nil
}
