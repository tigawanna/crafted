// Package models holds Go row structs for the desktop's typed tables. They are
// for concrete read queries (see store/README.md, "Generic vs concrete
// queries"). Writes never go through them: every write is an event through
// the engine, so the event log stays the only way rows change.
//
// models_gen.go is generated from the Drizzle schema; this file is the
// hand-written support it needs.
package models

import (
	"database/sql/driver"
	"fmt"
)

// JSONText is a JSON column's raw text (Drizzle `mode: "json"`). It stays raw
// so each query decides what Go type to unmarshal into.
//
// It plugs into database/sql through two implicit interfaces: Scan makes it a
// sql.Scanner (reading), Value a driver.Valuer (writing a bound parameter).
// MarshalJSON keeps it as JSON, not a base64 string, when sent to the frontend.
type JSONText []byte

// Scan copies the column value. The driver may hand back string or []byte;
// a []byte from the driver is only valid until the next Scan, hence the copy.
// Scan needs a pointer receiver (*JSONText) because it changes the value.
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

// Value writes the text back as a string parameter.
func (j JSONText) Value() (driver.Value, error) {
	if j == nil {
		return nil, nil
	}
	return string(j), nil
}

// MarshalJSON emits the stored JSON as is ("null" when empty).
func (j JSONText) MarshalJSON() ([]byte, error) {
	if len(j) == 0 {
		return []byte("null"), nil
	}
	return j, nil
}

// UnmarshalJSON keeps a copy of the raw JSON.
func (j *JSONText) UnmarshalJSON(data []byte) error {
	*j = append(JSONText(nil), data...)
	return nil
}
