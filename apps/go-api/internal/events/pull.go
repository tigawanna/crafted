package events

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strconv"

	"github.com/google/uuid"
	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/database"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
)

const (
	pullLimit    = 200
	pullMaxBytes = 3_500_000
	// rowOverhead roughly covers the fields around a payload.
	rowOverhead = 512
	backendRow  = 1
)

// PullResult is one page of events, oldest first.
type PullResult struct {
	Events  []ServerEvent `json:"events"`
	Cursor  string        `json:"cursor"`
	HasMore bool          `json:"hasMore"`
	// BackendID identifies this copy of the log. A device that sees it change
	// throws away its cursor and starts over.
	BackendID string `json:"backendId"`
}

// Pull returns the user's events after the cursor `since`.
func (l Log) Pull(ctx context.Context, userID string, since int64) (PullResult, error) {
	page, err := l.page(ctx, userID, since)
	if err != nil {
		return PullResult{}, fmt.Errorf("pull events: %w", err)
	}
	page.BackendID, err = l.backendID(ctx, userID)
	if err != nil {
		return PullResult{}, fmt.Errorf("read backend id: %w", err)
	}
	return page, nil
}

func (l Log) page(ctx context.Context, userID string, since int64) (PullResult, error) {
	result := PullResult{Events: []ServerEvent{}, Cursor: strconv.FormatInt(since, 10)}
	cols := models.SyncEventCols
	hidden := []any{resetCollection}
	for _, collection := range localOnly {
		hidden = append(hidden, collection)
	}

	rows, err := l.DB.WithContext(ctx).
		Select(cols.GlobalSeq, cols.EventID, cols.CollectionID, cols.Type, cols.Key, cols.Payload,
			cols.Previous, cols.TxID, cols.ClientID, cols.SchemaVersion, cols.ClientTimestamp).
		From(models.SyncEvent{}.TableName()).
		Where(dbx.HashExp{cols.UserID: userID}).
		AndWhere(dbx.NewExp(cols.GlobalSeq+" > {:since}", dbx.Params{"since": since})).
		AndWhere(dbx.NotIn(cols.CollectionID, hidden...)).
		OrderBy(cols.GlobalSeq).
		Limit(pullLimit).
		Rows()
	if err != nil {
		return PullResult{}, err
	}
	// Rows holds a database connection until it is closed. defer closes it on
	// every return below, including the early stop.
	defer rows.Close()

	// Reading row by row, instead of All(), lets us stop once the page is big
	// enough: 200 large rows would not fit in this server's memory.
	bytes := 0
	for rows.Next() {
		var row models.SyncEvent
		if err := rows.ScanStruct(&row); err != nil {
			return PullResult{}, err
		}
		event := toServerEvent(row)
		bytes += len(event.Payload) + len(event.Previous) + rowOverhead
		if len(result.Events) > 0 && bytes > pullMaxBytes {
			result.HasMore = true
			return result, nil
		}
		result.Events = append(result.Events, event)
		result.Cursor = event.Cursor
	}
	// Next also returns false when the connection breaks, so ask which it was.
	if err := rows.Err(); err != nil {
		return PullResult{}, err
	}
	result.HasMore = len(result.Events) == pullLimit
	return result, nil
}

func toServerEvent(row models.SyncEvent) ServerEvent {
	event := ServerEvent{
		GlobalSeq:     row.GlobalSeq,
		EventID:       row.EventID,
		CollectionID:  row.CollectionID,
		Type:          row.Type,
		Key:           row.Key,
		Payload:       row.Payload,
		TxID:          row.TxID,
		ClientID:      row.ClientID,
		SchemaVersion: row.SchemaVersion,
		Timestamp:     row.ClientTimestamp,
		Cursor:        strconv.FormatInt(row.GlobalSeq, 10),
	}
	if row.Previous != nil { // a text column holding JSON; nil is sent as null
		event.Previous = models.JSONText(*row.Previous)
	}
	return event
}

// backendID is the id of this event store, plus the position of the user's last
// log rebuild, so only that user's devices start over after one.
func (l Log) backendID(ctx context.Context, userID string) (string, error) {
	db := l.DB.WithContext(ctx)
	backend, event := models.SyncBackendCols, models.SyncEventCols
	var row struct {
		BackendID string `db:"backend_id"`
		ResetSeq  *int64 `db:"reset_seq"`
	}
	read := func() error {
		return db.Select("b."+backend.BackendID, "MAX(e."+event.GlobalSeq+") AS reset_seq").
			From(models.SyncBackend{}.TableName()+" b").
			LeftJoin(models.SyncEvent{}.TableName()+" e", dbx.HashExp{
				"e." + event.CollectionID: resetCollection,
				"e." + event.Key:          userID,
			}).
			Where(dbx.HashExp{"b." + backend.ID: backendRow}).
			GroupBy("b." + backend.BackendID).
			One(&row)
	}
	err := read()
	if errors.Is(err, sql.ErrNoRows) {
		// A brand-new database. If another request creates the row first, ours
		// fails as a duplicate and the second read finds theirs.
		_, err = db.Insert(models.SyncBackend{}.TableName(), dbx.Params{
			backend.ID: backendRow, backend.BackendID: uuid.NewString(),
		}).Execute()
		if err == nil || database.IsUniqueViolation(err) {
			err = read()
		}
	}
	if err != nil {
		return "", err
	}
	if row.ResetSeq != nil {
		return fmt.Sprintf("%s:%d", row.BackendID, *row.ResetSeq), nil
	}
	return row.BackendID, nil
}
