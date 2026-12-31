package resumes

import (
	"fmt"

	"github.com/pocketbase/dbx"
)

// liveSQL lists the résumés a user holds, straight from the event log, so
// there is no separate counter that could drift from it.
//
// A résumé is live when its newest event is not a delete. The obvious query
// (DISTINCT ON key) reads every edit ever made: about 24 ms for 10,000 edits.
// This one hops through sync_event_userRow_idx instead, reading one index entry
// per résumé: about 2 ms for the same user. PostgreSQL calls it a "loose index
// scan". It is recursive, which the query builder cannot express.
//
//  1. Start at the user's highest résumé key and its newest event.
//  2. From each key found, jump to the next lower key and its newest event.
//  3. Stop when there is no lower key, and drop the ones that end in a delete.
const liveSQL = `
WITH RECURSIVE newest AS (
	(
		SELECT key, type FROM sync_event
		WHERE user_id = {:user} AND collection_id = {:collection}
		ORDER BY key DESC, global_seq DESC
		LIMIT 1
	)
	UNION ALL
	SELECT lower.key, lower.type
	FROM newest
	CROSS JOIN LATERAL (
		SELECT key, type FROM sync_event
		WHERE user_id = {:user} AND collection_id = {:collection} AND key < newest.key
		ORDER BY key DESC, global_seq DESC
		LIMIT 1
	) AS lower
)
SELECT key FROM newest WHERE type <> 'delete'`

// Live returns the keys of the résumés the user holds.
//
// db is a dbx.Builder, the interface *dbx.DB and *dbx.Tx share, so the same
// query runs on its own (credit balance) or inside a push's transaction.
func Live(db dbx.Builder, userID string) ([]string, error) {
	var keys []string
	err := db.NewQuery(liveSQL).
		Bind(dbx.Params{"user": userID, "collection": Collection}).
		Column(&keys)
	if err != nil {
		return nil, fmt.Errorf("list live resumes: %w", err)
	}
	return keys, nil
}
