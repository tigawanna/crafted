package tables

import (
	_ "embed" // blank import: //go:embed needs the package, not its names
	"encoding/json"
	"fmt"
	"sync"
)

// row-schemas.json is generated from the Zod row schemas in packages/app-db
// (`pnpm --filter @repo/app-db generate:row-schemas`, part of
// `task generate:schema`). Never edit it by hand.
//
//go:embed row-schemas.json
var rowSchemasJSON []byte

// RowSchemas is what the page knows about its collections, for Go code that
// writes rows without the page: each collection's JSON Schema, which ones
// stay on this device, and the résumé defaults.
type RowSchemas struct {
	// json.RawMessage keeps each schema as raw bytes; the validator parses
	// them later into its own types.
	Collections       map[string]json.RawMessage `json:"collections"`
	LocalOnly         []string                   `json:"localOnly"`
	EmptyResumeLayout json.RawMessage            `json:"emptyResumeLayout"`
	TemplateIDs       []string                   `json:"templateIds"`
}

// LoadRowSchemas parses the embedded file once. sync.OnceValues wraps a
// function so the first call runs it and every later call (from any
// goroutine) gets the same two results without running it again.
var LoadRowSchemas = sync.OnceValues(func() (RowSchemas, error) {
	var schemas RowSchemas
	if err := json.Unmarshal(rowSchemasJSON, &schemas); err != nil {
		return RowSchemas{}, fmt.Errorf("tables: row-schemas.json: %w", err)
	}
	return schemas, nil
})
