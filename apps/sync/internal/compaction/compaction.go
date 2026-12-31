package compaction

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/sync/internal/models"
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

// tryLock takes the two locks a push takes (events.lockUser), in the same
// order, but gives up at once if one is held instead of making a push wait.
func tryLock(tx *dbx.Tx, user string) (bool, error) {
	var free bool
	err := tx.NewQuery(`SELECT pg_try_advisory_xact_lock_shared(hashtext('ajr:event-log'))`).Row(&free)
	if err != nil || !free {
		return false, err
	}
	err = tx.NewQuery(`SELECT pg_try_advisory_xact_lock(hashtext('ajr:user:' || {:user}))`).
		Bind(dbx.Params{"user": user}).Row(&free)
	return free, err
}

// eventColumns works out in SQL whether a payload is a complete row, so the
// payloads themselves stay in the database. The clients put these three fields
// in every complete row. jsonb_typeof of a missing field is NULL, which
// COALESCE turns into false.
const eventColumns = `
	SELECT global_seq, collection_id, key, type,
		CAST(FLOOR(EXTRACT(EPOCH FROM server_timestamp) * 1000) AS bigint) AS at,
		COALESCE(
			type <> 'delete' AND payload -> 'id' = to_jsonb(key)
			AND jsonb_typeof(payload -> 'createdAt') = 'number'
			AND jsonb_typeof(payload -> 'updatedAt') = 'number',
			false
		) AS snapshot
	FROM sync_event `

// load reads the events after the checkpoint and, for rows that begin with a
// partial update, that row's older events too.
func load(tx *dbx.Tx, user string, after int64, limit int) ([]Event, error) {
	var events []Event
	err := tx.NewQuery(eventColumns + `WHERE user_id = {:user} AND global_seq > {:after} ORDER BY global_seq LIMIT {:limit}`).
		Bind(dbx.Params{"user": user, "after": after, "limit": limit}).All(&events)
	if err != nil {
		return nil, fmt.Errorf("load events: %w", err)
	}
	missing := unanchored(events)
	if len(missing) == 0 {
		return events, nil
	}
	// One JSON parameter carries all the rows to look for; Postgres unpacks it.
	wanted, err := json.Marshal(missing)
	if err != nil {
		return nil, err
	}
	var older []Event
	err = tx.NewQuery(eventColumns + `e
		WHERE user_id = {:user} AND EXISTS (
			SELECT 1 FROM json_to_recordset({:rows}::json) AS w ("collectionId" text, key text, seq bigint)
			WHERE w."collectionId" = e.collection_id AND w.key = e.key AND e.global_seq < w.seq
		)
		ORDER BY global_seq LIMIT {:limit}`).
		Bind(dbx.Params{"user": user, "rows": string(wanted), "limit": limit}).All(&older)
	if err != nil {
		return nil, fmt.Errorf("load older events: %w", err)
	}
	// Each older event comes before its row's first one, so none is in both
	// lists. Sort them together again: the rules rely on the order.
	events = append(older, events...)
	slices.SortFunc(events, func(a, b Event) int { return int(a.Seq - b.Seq) })
	return events, nil
}

func deleteEvents(tx *dbx.Tx, user string, seqs []int64) error {
	if len(seqs) == 0 {
		return nil
	}
	encoded, err := json.Marshal(seqs)
	if err != nil {
		return err
	}
	deleted, err := tx.NewQuery(`
		DELETE FROM sync_event WHERE user_id = {:user}
			AND global_seq IN (SELECT CAST(value AS bigint) FROM json_array_elements_text({:seqs}::json))`).
		Bind(dbx.Params{"user": user, "seqs": string(encoded)}).Execute()
	if err != nil {
		return fmt.Errorf("delete events: %w", err)
	}
	// The user is locked, so exactly the planned events must have gone. An
	// error here rolls the transaction back.
	if count, err := deleted.RowsAffected(); err != nil || count != int64(len(seqs)) {
		return errors.Join(err, fmt.Errorf("planned to delete %d events, deleted %d", len(seqs), count))
	}
	return nil
}

func moveCheckpoint(tx *dbx.Tx, user string, through int64, removed int) error {
	_, err := tx.NewQuery(`
		INSERT INTO sync_squash_state AS s (user_id, squashed_through_seq, squashed_at, removed_events)
		VALUES ({:user}, {:through}, now(), {:removed})
		ON CONFLICT (user_id) DO UPDATE SET
			squashed_through_seq = GREATEST(s.squashed_through_seq, excluded.squashed_through_seq),
			squashed_at = excluded.squashed_at,
			removed_events = s.removed_events + excluded.removed_events`).
		Bind(dbx.Params{"user": user, "through": through, "removed": removed}).Execute()
	if err != nil {
		return fmt.Errorf("move checkpoint: %w", err)
	}
	return nil
}
