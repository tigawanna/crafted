package publicresumes

import (
	_ "embed" // blank import: //go:embed needs the package, not its names
	"encoding/json"
	"fmt"
	"sync"

	"github.com/google/jsonschema-go/jsonschema"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
)

// The shape of a printable résumé, generated from the web app's Zod schema.
// Never edit it by hand: `pnpm --filter @repo/db db:generate:sync`.
//
//go:embed document-schema.json
var documentSchemaJSON []byte

// documentSchema is parsed on first use. sync.OnceValues wraps a function so
// that the first call runs it and later calls, from any goroutine, get the same
// two results.
var documentSchema = sync.OnceValues(func() (*jsonschema.Resolved, error) {
	var schema jsonschema.Schema
	if err := json.Unmarshal(documentSchemaJSON, &schema); err != nil {
		return nil, fmt.Errorf("document-schema.json: %w", err)
	}
	return schema.Resolve(nil)
})

// cleanDocument checks a résumé against the schema and drops every field the
// schema does not list. What it returns is shown to anyone with the link, so a
// field the page never meant to share must not get through.
func cleanDocument(raw []byte) ([]byte, error) {
	schema, err := documentSchema()
	if err != nil {
		return nil, err
	}
	var document any
	if err := json.Unmarshal(raw, &document); err != nil {
		return nil, problem.BadRequest("document is not a résumé")
	}
	if err := schema.Validate(document); err != nil {
		return nil, problem.BadRequest("document is not a valid résumé: " + err.Error())
	}
	return json.Marshal(onlyKnown(document, schema.Schema()))
}

func onlyKnown(value any, schema *jsonschema.Schema) any {
	switch value := value.(type) {
	case map[string]any:
		known := make(map[string]any, len(value))
		for name, property := range schema.Properties {
			if field, ok := value[name]; ok {
				known[name] = onlyKnown(field, property)
			}
		}
		return known
	case []any:
		for i := range value {
			value[i] = onlyKnown(value[i], schema.Items)
		}
	}
	return value
}
