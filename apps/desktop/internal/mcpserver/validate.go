package mcpserver

import (
	"encoding/json"
	"fmt"
	"maps"
	"slices"
	"sort"
	"strings"

	"github.com/google/jsonschema-go/jsonschema"
	"github.com/tigawanna/crafted/apps/desktop/internal/store/tables"
)

// validator checks rows against the JSON Schema generated from the page's Zod
// row schemas (tables.LoadRowSchemas). It is the wall between an agent and the
// event log: a row that the page itself would refuse never gets written.
type validator struct {
	// resolved holds one compiled schema per collection. It is filled once in
	// newValidator and only read afterwards, so many tool calls can share it
	// without a lock.
	resolved map[string]*jsonschema.Resolved
	fields   map[string][]string // collection → its fields, sorted
	required map[string][]string
	types    map[string]map[string]string // collection → field → short type, for list_collections
	layout   json.RawMessage              // the page's emptyResumeLayout()
	template []string                     // the page's TEMPLATE_IDS
}

func newValidator() (*validator, error) {
	schemas, err := tables.LoadRowSchemas()
	if err != nil {
		return nil, err
	}
	v := &validator{
		resolved: map[string]*jsonschema.Resolved{},
		fields:   map[string][]string{},
		required: map[string][]string{},
		types:    map[string]map[string]string{},
		layout:   schemas.EmptyResumeLayout,
		template: schemas.TemplateIDs,
	}
	for name, raw := range schemas.Collections {
		var schema jsonschema.Schema
		if err := json.Unmarshal(raw, &schema); err != nil {
			return nil, fmt.Errorf("schema %s: %w", name, err)
		}
		resolved, err := schema.Resolve(nil)
		if err != nil {
			return nil, fmt.Errorf("resolve %s: %w", name, err)
		}
		v.resolved[name] = resolved
		v.types[name] = map[string]string{}
		for field, property := range schema.Properties {
			v.fields[name] = append(v.fields[name], field)
			v.types[name][field] = shortType(property, slices.Contains(schema.Required, field))
		}
		sort.Strings(v.fields[name])
		v.required[name] = schema.Required
	}
	return v, nil
}

// known reports whether the page defines this collection.
func (v *validator) known(collection string) bool {
	_, ok := v.resolved[collection]
	return ok
}

// hasField reports whether the collection's rows have this field.
func (v *validator) hasField(collection, field string) bool {
	return slices.Contains(v.fields[collection], field)
}

// rejectUnknown refuses fields the collection doesn't have. JSON Schema from
// a Zod object allows extra keys (Zod strips them), so this is checked here:
// an agent that invents a field gets told, rather than losing it silently.
func (v *validator) rejectUnknown(collection string, fields map[string]any) error {
	for field := range fields {
		if !v.hasField(collection, field) {
			return fmt.Errorf("%s has no field %q; its fields are %v", collection, field, v.fields[collection])
		}
	}
	return nil
}

// check fills the schema's defaults (as Zod's .default() would on insert),
// then validates the whole row. row is changed in place by the defaults.
func (v *validator) check(collection string, row map[string]any) error {
	resolved, ok := v.resolved[collection]
	if !ok {
		return fmt.Errorf("unknown collection %q", collection)
	}
	// Numbers decoded from JSON into `any` are float64, and the validator
	// expects JSON-shaped values, so round-trip once to normalize what Go
	// code put in the map (int64 timestamps, typed slices).
	normalized, err := toJSONMap(row)
	if err != nil {
		return err
	}
	if err := resolved.ApplyDefaults(&normalized); err != nil {
		return fmt.Errorf("%s: defaults: %w", collection, err)
	}
	if err := resolved.Validate(normalized); err != nil {
		return fmt.Errorf("%s row doesn't match its schema: %w", collection, err)
	}
	// Put the checked, JSON-shaped row back (defaults included), so what is
	// written is exactly what was validated. clear empties a map in place.
	clear(row)
	maps.Copy(row, normalized)
	return nil
}

func toJSONMap(row map[string]any) (map[string]any, error) {
	raw, err := json.Marshal(row)
	if err != nil {
		return nil, err
	}
	var out map[string]any
	return out, json.Unmarshal(raw, &out)
}

// shortType describes a field for an agent: "string", "number|null",
// "saved|applied|…" for an enum, "object", with " (optional)" when the row
// may leave it out.
func shortType(property *jsonschema.Schema, required bool) string {
	var parts []string
	switch {
	case len(property.Enum) > 0:
		for _, value := range property.Enum {
			parts = append(parts, fmt.Sprint(value))
		}
	case property.Type != "":
		parts = []string{property.Type}
	case len(property.Types) > 0:
		parts = property.Types
	case len(property.AnyOf) > 0:
		for _, option := range property.AnyOf {
			parts = append(parts, shortType(option, true))
		}
	default:
		parts = []string{"any"}
	}
	text := strings.Join(parts, "|")
	if !required {
		text += " (optional)"
	}
	return text
}
