package compaction

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
)

// Options limits a run. The zero value of a limit means its default.
type Options struct {
	// UserID runs for one user only.
	UserID string
	// Retention is how old an event must be; never less than an hour, so a
	// device that is syncing right now is left alone.
	Retention time.Duration
	// DryRun counts what would go and changes nothing.
	DryRun           bool
	MaxUsers         int
	MaxEventsPerUser int
	// TimeBudget is checked between users.
	TimeBudget time.Duration
}

// within applies the default and keeps a limit inside sensible bounds.
func within[T int | time.Duration](value, fallback, low, high T) T {
	if value == 0 {
		value = fallback
	}
	return min(high, max(low, value))
}

func (o Options) normalized() Options {
	const day = 24 * time.Hour
	o.Retention = within(o.Retention, 7*day, time.Hour, 365*day)
	o.MaxUsers = within(o.MaxUsers, 100, 1, 500)
	o.MaxEventsPerUser = within(o.MaxEventsPerUser, 5000, 100, 20_000)
	o.TimeBudget = within(o.TimeBudget, 2*time.Minute, time.Second, 10*time.Minute)
	return o
}

// Result is what a run did, or on a dry run would have done.
type Result struct {
	Users   int     `json:"users"`
	Scanned int     `json:"scanned"`
	Removed int     `json:"removed"`
	Reasons Reasons `json:"reasons"`
	// Before is the cutoff in milliseconds: only older events could go.
	Before int64 `json:"before"`
}

// Run compacts the logs of the users who waited longest.
func Run(ctx context.Context, database *dbx.DB, options Options) (Result, error) {
	options = options.normalized()
	started := time.Now()
	result := Result{Before: started.Add(-options.Retention).UnixMilli()}
	users, err := candidates(ctx, database, options, result.Before)
	if err != nil {
		return result, err
	}
	result.Users = len(users)
	for _, user := range users {
		if time.Since(started) >= options.TimeBudget {
			break // the rest come first next time
		}
		if err := compactUser(ctx, database, user, options, &result); err != nil {
			return result, fmt.Errorf("compact log of user %s: %w", user, err)
		}
	}
	return result, nil
}

// candidates finds users with old events that no run has looked at yet.
func candidates(ctx context.Context, database *dbx.DB, options Options, before int64) ([]string, error) {
	if options.UserID != "" {
		return []string{options.UserID}, nil
	}
	const query = `
		SELECT u.id FROM "user" u
		LEFT JOIN sync_squash_state s ON s.user_id = u.id
		WHERE EXISTS (
			SELECT 1 FROM sync_event e
			WHERE e.user_id = u.id AND e.global_seq > COALESCE(s.squashed_through_seq, 0)
				AND e.server_timestamp < to_timestamp({:before} / 1000.0)
		)
		ORDER BY s.squashed_at ASC NULLS FIRST, u.id
		LIMIT {:limit}`
	var users []string
	err := database.WithContext(ctx).NewQuery(query).
		Bind(dbx.Params{"before": before, "limit": options.MaxUsers}).Column(&users)
	if err != nil {
		return nil, fmt.Errorf("find users to compact: %w", err)
	}
	return users, nil
}

// compactUser handles one user in one transaction: either every planned event
// goes and the checkpoint moves, or nothing changes.
func compactUser(ctx context.Context, database *dbx.DB, user string, options Options, result *Result) error {
	db := database.WithContext(ctx)
	return db.TransactionalContext(ctx, nil, func(tx *dbx.Tx) error {
		free, err := tryLock(tx, user)
		if err != nil || !free {
			return err // busy: this user is syncing, so leave them for next time
		}
		var current int64
		err = tx.Select(models.SyncSquashStateCols.SquashedThroughSeq).From(models.SyncSquashState{}.TableName()).
			Where(dbx.HashExp{models.SyncSquashStateCols.UserID: user}).Row(&current)
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return fmt.Errorf("read checkpoint: %w", err)
		}
		events, err := load(tx, user, current, options.MaxEventsPerUser)
		if err != nil || len(events) == 0 {
			return err
		}
		remove, reasons := plan(events, result.Before)
		result.Scanned += len(events)
		result.Removed += len(remove)
		result.Reasons.Superseded += reasons.Superseded
		result.Reasons.Deleted += reasons.Deleted
		if options.DryRun {
			return nil
		}
		if err := deleteEvents(tx, user, remove); err != nil {
			return err
		}
		return moveCheckpoint(tx, user, checkpoint(events, result.Before, current), len(remove))
	})
}
