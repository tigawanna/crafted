// Package events stores and serves the append-only sync log. A device pushes
// the edits it made and pulls the edits other devices made; payloads pass
// through untouched.
package events

import (
	"encoding/json"
	"errors"
	"fmt"
	"slices"

	"github.com/tigawanna/crafted/apps/go-api/internal/models"
)

// Event is one edit as a device sends it. json.RawMessage keeps a field's bytes
// undecoded: we only check that a payload is an object, Postgres stores the rest.
type Event struct {
	EventID       string          `json:"eventId"`
	CollectionID  string          `json:"collectionId"`
	Type          string          `json:"type"`
	Key           Key             `json:"key"`
	Payload       json.RawMessage `json:"payload"`
	Previous      json.RawMessage `json:"previous,omitempty"`
	TxID          string          `json:"txId"`
	ClientID      string          `json:"clientId"`
	SchemaVersion int32           `json:"schemaVersion"`
	Timestamp     int64           `json:"timestamp"`

	// missing names a required field the JSON did not have. Lowercase fields are
	// private to this package, and encoding/json never touches them.
	missing string
}

// UnmarshalJSON is called by encoding/json for every Event it decodes. It
// notices fields that are absent: on its own, encoding/json leaves those at
// their zero value, so an edit without a key would be stored under the key "".
func (e *Event) UnmarshalJSON(data []byte) error {
	// A new type made from Event has its fields but not its methods. Decoding
	// into Event itself would call this method again, forever.
	type fields Event
	// Embedding *fields decodes everything straight into e, except the three
	// names repeated here: the outer field wins. A pointer can be nil, which is
	// how "absent" (or null) differs from "" and 0.
	wire := struct {
		*fields
		Key           *Key   `json:"key"`
		SchemaVersion *int32 `json:"schemaVersion"`
		Timestamp     *int64 `json:"timestamp"`
	}{fields: (*fields)(e)}
	if err := json.Unmarshal(data, &wire); err != nil {
		return err
	}
	switch {
	case wire.Key == nil:
		e.missing = "key"
	case wire.SchemaVersion == nil:
		e.missing = "schemaVersion"
	case wire.Timestamp == nil:
		e.missing = "timestamp"
	default:
		e.Key, e.SchemaVersion, e.Timestamp = *wire.Key, *wire.SchemaVersion, *wire.Timestamp
	}
	return nil
}

// Key is a row id. Clients may send a string or a number; the log stores text.
type Key string

// UnmarshalJSON is called by encoding/json for every Key it decodes.
func (k *Key) UnmarshalJSON(data []byte) error {
	var text string
	if err := json.Unmarshal(data, &text); err == nil {
		*k = Key(text)
		return nil
	}
	var number json.Number
	if err := json.Unmarshal(data, &number); err != nil || number == "" {
		return errors.New("key must be a string or a number")
	}
	*k = Key(number.String())
	return nil
}

var eventTypes = []string{"insert", "update", "delete"}

// Validate checks the shape of a batch before any database work.
func Validate(batch []Event) error {
	for i, event := range batch {
		switch {
		case event.EventID == "" || event.TxID == "" || event.ClientID == "":
			return fmt.Errorf("event %d: eventId, txId and clientId are required", i)
		case event.CollectionID == "":
			return fmt.Errorf("event %d: collectionId is required", i)
		case event.missing != "":
			return fmt.Errorf("event %d: %s is required", i, event.missing)
		case !slices.Contains(eventTypes, event.Type):
			return fmt.Errorf("event %d: type must be insert, update or delete", i)
		case !isObject(event.Payload):
			return fmt.Errorf("event %d: payload must be an object", i)
		case len(event.Previous) > 0 && string(event.Previous) != "null" && !isObject(event.Previous):
			return fmt.Errorf("event %d: previous must be an object or null", i)
		}
	}
	return nil
}

// isObject can look at the first byte only: encoding/json has already checked
// that the value is valid JSON and trimmed the space around it.
func isObject(raw json.RawMessage) bool {
	return len(raw) > 0 && raw[0] == '{'
}

// ServerEvent is one stored edit as devices receive it.
type ServerEvent struct {
	GlobalSeq     int64           `json:"globalSeq"`
	EventID       string          `json:"eventId"`
	CollectionID  string          `json:"collectionId"`
	Type          string          `json:"type"`
	Key           string          `json:"key"`
	Payload       models.JSONText `json:"payload"`
	Previous      models.JSONText `json:"previous"`
	TxID          string          `json:"txId"`
	ClientID      string          `json:"clientId"`
	SchemaVersion int64           `json:"schemaVersion"`
	Timestamp     int64           `json:"timestamp"`
	Cursor        string          `json:"cursor"`
}
