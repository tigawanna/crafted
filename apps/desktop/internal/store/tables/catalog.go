// Package tables owns the desktop's SQL schema: the typed tables generated from
// the Drizzle schema in packages/db, the desktop-only tables in local.sql, and
// a RowStore that maps camelCase payload fields to snake_case columns.
//
// Nothing here is hand-written DDL. Regenerate with
// `pnpm --filter @repo/db db:generate:desktop`, which rewrites migrations/ and
// manifest.json.
package tables

import (
	"embed"
	"encoding/json"
	"fmt"
)

// `//go:embed` is a compiler directive: the files are baked into the binary at
// build time, so the app ships its schema without reading anything from disk.
// The comment must sit directly above a package-level var with no blank line.
// A []byte or string var takes one file; an embed.FS takes patterns.
// Embedding a folder by name skips files starting with "_" or ".", which
// would drop drizzle-kit's _journal.json, so it is named explicitly.
// (The snapshot files in meta/ are drizzle-kit's diff state, not needed here.)

//go:embed manifest.json
var manifestJSON []byte

//go:embed migrations/*.sql migrations/meta/_journal.json
var migrationsFS embed.FS

//go:embed local.sql
var localSQL string

// Kind is how a column's values cross between JSON payloads and SQLite.
type Kind string

const (
	KindText    Kind = "text"
	KindInteger Kind = "integer" // numbers and timestamp_ms dates
	KindBoolean Kind = "boolean" // stored 0/1, read back as true/false
	KindJSON    Kind = "json"    // objects/arrays stored as JSON text
	KindBlob    Kind = "blob"    // base64 in payloads, bytes in SQLite
)

// Column maps one payload field to its SQL column.
type Column struct {
	Field  string `json:"field"`
	Column string `json:"column"`
	Kind   Kind   `json:"kind"`
}

// declared returns a SQL type name for es.SQLValue / es.ScanValue, which pick
// their conversions by substring ("JSON", "BOOL", "BLOB") of a declared type.
// The manifest knows the real kind; SQLite's declared types don't (Drizzle
// declares JSON and booleans as text and integer).
func (c Column) declared() string {
	switch c.Kind {
	case KindJSON:
		return "JSON"
	case KindBoolean:
		return "BOOLEAN"
	case KindBlob:
		return "BLOB"
	case KindInteger:
		return "INTEGER"
	default:
		return "TEXT"
	}
}

// spec is one manifest entry. Derived fields (embeddings) are accepted in
// payloads and dropped: each device computes them and keeps them locally.
type spec struct {
	Table   string   `json:"table"`
	Key     string   `json:"key"` // SQL name of the primary key column
	Columns []Column `json:"columns"`
	Derived []string `json:"derived"`
}

// Catalog is the parsed manifest: collection id → its table spec.
type Catalog struct {
	specs map[string]spec
}

// LoadCatalog parses the embedded manifest.
func LoadCatalog() (*Catalog, error) {
	var specs map[string]spec
	if err := json.Unmarshal(manifestJSON, &specs); err != nil {
		return nil, fmt.Errorf("tables: parse manifest: %w", err)
	}
	return &Catalog{specs: specs}, nil
}

// Table builds the RowStore for one collection. ok is false when the manifest
// has no table for it; the caller then falls back to a JSON table.
func (c *Catalog) Table(collection string, localOnly bool) (table *Table, ok bool, err error) {
	s, ok := c.specs[collection]
	if !ok {
		return nil, false, nil
	}
	table, err = newTable(collection, localOnly, s)
	return table, true, err
}

// tableNames lists every SQL table the manifest declares.
func (c *Catalog) tableNames() []string {
	names := make([]string, 0, len(c.specs))
	for _, s := range c.specs {
		names = append(names, s.Table)
	}
	return names
}
