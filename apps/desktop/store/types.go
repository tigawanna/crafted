// Package store owns the desktop's local database: event-sourced-go on a SQLite
// file in the OS app-data directory, exposed to the frontend as a Wails service.
package store

import es "github.com/tigawanna/locally-first/packages/event-sourced-go"

// ChangedEvent carries es.Change to the frontend after every committed write,
// local or pulled.
const ChangedEvent = "store:changed"

// CollectionSpec is one app collection, as the frontend's collection configs
// define it. The frontend passes the list to Open so the configs stay the single
// source of truth.
type CollectionSpec struct {
	ID        string `json:"id"`
	LocalOnly bool   `json:"localOnly"`
}

// OpType is the kind of write in an Apply batch.
type OpType string

const (
	OpInsert OpType = "insert"
	OpUpdate OpType = "update"
	OpDelete OpType = "delete"
)

// Op is one row write. Update merges Row into the stored row; Delete only needs Key.
type Op struct {
	Type       OpType         `json:"type"`
	Collection string         `json:"collection"`
	Key        string         `json:"key"`
	Row        map[string]any `json:"row,omitempty"`
}

// SyncSummary is the frontend's view of one sync run.
type SyncSummary struct {
	Pushed   int      `json:"pushed"`
	Pulled   int      `json:"pulled"`
	Deferred bool     `json:"deferred"`
	Errors   []string `json:"errors"`
}

// History is this device's event log.
type History struct {
	Outbox []es.OutboxEntry `json:"outbox"`
	Inbox  []es.InboxEntry  `json:"inbox"`
}
