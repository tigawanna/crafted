// Package store owns the desktop's local database: event-sourced-go on a SQLite
// file in the OS app-data directory, exposed to the frontend as a Wails service.
//
// Start with README.md in this folder for the data flow.
package store

// `es` is an import alias: the package is used as es.Engine, es.Query, ...
import es "github.com/tigawanna/locally-first/packages/event-sourced-go"

// ChangedEvent carries es.Change to the frontend after every committed write,
// local or pulled.
const ChangedEvent = "store:changed"

// StatusEvent carries es.SyncStatus to the frontend whenever the sync state
// moves without a row changing: a push confirmed, an event failed or was
// dead-lettered, a dead letter retried or discarded. The events page needs it
// because none of those fire ChangedEvent.
const StatusEvent = "store:status"

// CollectionSpec is one app collection, as the frontend's collection configs
// define it. The frontend passes the list to Open so the configs stay the single
// source of truth.
//
// The `json:"..."` text after each field is a struct tag. encoding/json (and
// so the Wails bridge) reads it to pick the JSON key, so Go's ID becomes "id".
type CollectionSpec struct {
	ID        string `json:"id"`
	LocalOnly bool   `json:"localOnly"` // true: stays on this device, never synced
}

// OpType is the kind of write in an Apply batch. A named type over string
// keeps the plain-string API while letting functions say "an OpType" rather
// than "any string".
type OpType string

const (
	OpInsert OpType = "insert"
	OpUpdate OpType = "update"
	OpDelete OpType = "delete"
)

// Op is one row write. Update merges Row into the stored row; Delete only needs Key.
//
// map[string]any is Go's "any JSON object": keys are strings, values can be
// anything (any is an alias for interface{}). `omitempty` leaves "row" out of
// the JSON when the map is nil or empty.
type Op struct {
	Type       OpType         `json:"type"`
	Collection string         `json:"collection"`
	Key        string         `json:"key"`
	Row        map[string]any `json:"row,omitempty"`
}

// SyncSummary is the frontend's view of one sync run. Errors are strings, not
// error values, because the error interface does not serialize to JSON.
type SyncSummary struct {
	Pushed   int      `json:"pushed"`
	Pulled   int      `json:"pulled"`
	Deferred bool     `json:"deferred"` // the server asked us to hold the batch
	Errors   []string `json:"errors"`
}

// History is this device's event log: Outbox holds events written here,
// Inbox holds events pulled from the server.
type History struct {
	Outbox []es.OutboxEntry `json:"outbox"`
	Inbox  []es.InboxEntry  `json:"inbox"`
}
