package events

import (
	"encoding/json"
	"fmt"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
)

// lockUser makes pushes for one user take turns until the transaction ends.
//
// Without it two devices could both read "19 résumés" and both add the 20th.
// It also keeps sequence numbers in commit order: if event 8 became visible
// before event 7, a device that pulled in between would skip 7 for good.
//
// These are Postgres advisory locks: locks on a number the app chooses, not on
// a row. hashtext turns our names into numbers. Nest and the compaction job take
// the same two, so all three keep out of each other's way. The first is
// shared (pushes for different users run side by side) and only compaction
// takes it exclusively. Always in this order: two programs taking the same two
// locks in opposite orders would each wait for the other forever.
//
// Each is its own statement, before the credit check, because a statement sees
// the data as of when it started: a check that shared a statement with the
// lock would count the résumés from before it got its turn.
func lockUser(tx *dbx.Tx, userID string) error {
	const shared = `SELECT pg_advisory_xact_lock_shared(hashtext('ajr:event-log'))`
	const exclusive = `SELECT pg_advisory_xact_lock(hashtext('ajr:user:' || {:user}))`
	if _, err := tx.NewQuery(shared).Execute(); err != nil {
		return fmt.Errorf("lock event log: %w", err)
	}
	if _, err := tx.NewQuery(exclusive).Bind(dbx.Params{"user": userID}).Execute(); err != nil {
		return fmt.Errorf("lock user: %w", err)
	}
	return nil
}

// insertSQL stores a whole batch in one statement by sending it as a single
// JSON parameter that Postgres unpacks into rows. The query builder would need
// one statement per event, so fifty edits would mean fifty network round trips.
//
// WITH ORDINALITY numbers the rows, and ordering by it hands out sequence
// numbers in the order the edits were made. Events already stored are skipped,
// which makes sending a batch twice harmless.
const insertSQL = `
INSERT INTO sync_event (
	event_id, user_id, collection_id, type, key, payload, previous,
	tx_id, client_id, schema_version, client_timestamp
)
SELECT
	"eventId", {:user}, "collectionId", type, key, payload, previous::text,
	"txId", "clientId", "schemaVersion", timestamp
FROM ROWS FROM (
	json_to_recordset({:events}::json) AS (
		"eventId" text, "collectionId" text, type text, key text,
		payload jsonb, previous jsonb,
		"txId" text, "clientId" text, "schemaVersion" int, timestamp bigint
	)
) WITH ORDINALITY AS event (
	"eventId", "collectionId", type, key, payload, previous,
	"txId", "clientId", "schemaVersion", timestamp, position
)
ORDER BY position
ON CONFLICT (event_id) DO NOTHING
RETURNING event_id, global_seq`

// insert stores the events and returns the ones that were new.
func insert(tx *dbx.Tx, userID string, batch []Event) ([]Confirmed, error) {
	if len(batch) == 0 {
		return nil, nil
	}
	encoded, err := json.Marshal(batch)
	if err != nil {
		return nil, fmt.Errorf("encode events: %w", err)
	}
	var inserted []Confirmed
	err = tx.NewQuery(insertSQL).
		Bind(dbx.Params{"user": userID, "events": string(encoded)}).
		All(&inserted)
	if err != nil {
		return nil, fmt.Errorf("insert events: %w", err)
	}
	return inserted, nil
}

// settle turns what happened into an answer for every event in the batch. An
// event that was not inserted may simply be stored already (the device never
// got our first answer), so those are looked up before anything is refused.
func settle(tx *dbx.Tx, userID string, limit int, batch []Event, inserted []Confirmed, refused map[string]bool) (PushResult, error) {
	seqs := make(map[string]int64, len(batch))
	for _, event := range inserted {
		seqs[event.EventID] = event.GlobalSeq
	}
	var missing []any
	for _, event := range batch {
		if _, ok := seqs[event.EventID]; !ok {
			missing = append(missing, event.EventID)
		}
	}
	if len(missing) > 0 {
		var stored []Confirmed
		err := tx.Select(models.SyncEventCols.EventID, models.SyncEventCols.GlobalSeq).
			From(models.SyncEvent{}.TableName()).
			Where(dbx.In(models.SyncEventCols.EventID, missing...)). // ... spreads the slice into arguments
			AndWhere(dbx.HashExp{models.SyncEventCols.UserID: userID}).
			All(&stored)
		if err != nil {
			return PushResult{}, fmt.Errorf("find stored events: %w", err)
		}
		for _, event := range stored {
			seqs[event.EventID] = event.GlobalSeq
		}
	}

	var result PushResult
	for _, event := range batch {
		seq, stored := seqs[event.EventID]
		switch {
		case stored:
			result.Confirmed = append(result.Confirmed, Confirmed{EventID: event.EventID, GlobalSeq: seq})
		case refused[event.EventID]:
			result.Failed = append(result.Failed, resumeLimitFailure(event.EventID, limit))
		default: // the id exists, but under another user
			result.Failed = append(result.Failed, Failure{EventID: event.EventID, Code: "EVENT_ID_TAKEN", Message: "This event id is already in use"})
		}
	}
	return result, nil
}
