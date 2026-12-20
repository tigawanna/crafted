package mcpserver

import (
	"context"
	"fmt"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// Library is what the tools need from the local store. *store.Service
// satisfies it without saying so: Go interfaces are implicit, so any type with
// these methods fits, and tests can pass a small fake instead of a database.
type Library interface {
	Count(collection string, where *es.Filter) (int, error)
	Names() ([]string, error)
}

// libraryCountsInput is the tool's arguments. The SDK builds the JSON Schema
// that clients see from this struct: the `json` struct tag names the field,
// `jsonschema` becomes its description, and omitempty marks it optional.
type libraryCountsInput struct {
	Collection string `json:"collection,omitempty" jsonschema:"one collection to count, such as job, resume or applicationAnswer; leave empty to count every collection"`
}

type collectionCount struct {
	Collection string `json:"collection"`
	Count      int    `json:"count"`
}

type libraryCountsOutput struct {
	Collections []collectionCount `json:"collections"`
}

// addLibraryCounts registers the spike's one tool. It runs in Go against the
// store; the page's own tools arrive over the bridge in the next step
// (docs/desktop/05-mcp.md → Order of work).
func addLibraryCounts(server *mcp.Server, library Library) {
	// mcp.AddTool is generic: the In and Out type parameters are inferred
	// from the handler, and the SDK decodes arguments into In, validates them
	// against the schema, and returns Out as structured content.
	mcp.AddTool(server, &mcp.Tool{
		Name:        "library_counts",
		Description: "How many rows each collection of the user's local CraVfted library holds (jobs, résumés, experience, answered questions…). Use it to see what data exists before reading it.",
		Annotations: &mcp.ToolAnnotations{ReadOnlyHint: true, OpenWorldHint: new(false)},
	}, func(_ context.Context, _ *mcp.CallToolRequest, input libraryCountsInput) (*mcp.CallToolResult, libraryCountsOutput, error) {
		names, err := collectionsToCount(library, input.Collection)
		if err != nil {
			return nil, libraryCountsOutput{}, err
		}
		output := libraryCountsOutput{Collections: make([]collectionCount, 0, len(names))}
		for _, name := range names {
			count, err := library.Count(name, nil)
			if err != nil {
				// %w wraps err, so callers can still match it with errors.Is.
				return nil, libraryCountsOutput{}, fmt.Errorf("count %s: %w", name, err)
			}
			output.Collections = append(output.Collections, collectionCount{Collection: name, Count: count})
		}
		// A nil result tells the SDK to fill in the text content from output.
		return nil, output, nil
	})
}

// collectionsToCount is every collection, or the one asked for once it is
// known to exist.
func collectionsToCount(library Library, asked string) ([]string, error) {
	names, err := library.Names()
	if err != nil {
		return nil, fmt.Errorf("the library isn't open yet; open the CraVfted desktop window first (%w)", err)
	}
	if asked == "" {
		return names, nil
	}
	for _, name := range names {
		if name == asked {
			return []string{asked}, nil
		}
	}
	return nil, fmt.Errorf("unknown collection %q; known collections: %v", asked, names)
}
