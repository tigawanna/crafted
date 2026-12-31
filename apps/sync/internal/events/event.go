// Package events stores and serves the append-only sync log. A device pushes
// the edits it made and pulls the edits other devices made; payloads pass
// through untouched.
package events

import (
	"encoding/json"
	"errors"
	"fmt"
	"slices"

	"github.com/tigawanna/crafted/apps/sync/internal/models"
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
