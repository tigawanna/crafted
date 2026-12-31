// Package models holds Go row structs for the Postgres tables this server
// touches. models_gen.go is generated from the Drizzle schema, which stays the
// only definition of those tables; this file is the hand-written support it
// needs.
package models

import "fmt"

// JSONText is a jsonb column's raw text. Sync only carries payloads from one
// device to another, so they are never decoded into Go values and back.
//
// It plugs into two packages through implicit interfaces (a type satisfies an
// interface just by having its methods): Scan makes it a sql.Scanner for
// reading rows, MarshalJSON a json.Marshaler for writing responses.
type JSONText []byte

// Scan copies the column value. The driver may hand back string or []byte; a
// []byte is only valid until the next row, hence the copy. Scan needs a pointer
// receiver (*JSONText) because it changes the value.
func (j *JSONText) Scan(src any) error {
	// A type switch: `v` takes the concrete type of each case.
	switch v := src.(type) {
	case string:
		*j = JSONText(v)
	case []byte:
		*j = append(JSONText(nil), v...)
	case nil:
		*j = nil
	default:
		return fmt.Errorf("models: cannot scan %T into JSONText", src)
	}
	return nil
}

// MarshalJSON emits the stored JSON as is ("null" when empty). Without it,
// encoding/json would write a []byte as a base64 string.
func (j JSONText) MarshalJSON() ([]byte, error) {
	if len(j) == 0 {
		return []byte("null"), nil
	}
	return j, nil
}
