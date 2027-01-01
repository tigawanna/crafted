package compaction

import (
	"encoding/json"
	"errors"
	"fmt"
	"slices"

	"github.com/pocketbase/dbx"
)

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
