package mcpserver

import (
	"context"
	"errors"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/tigawanna/crafted/apps/desktop/internal/embeddings"
)

// SearchFunc is embeddings.Service.Search's shape. Taking a function rather
// than the service keeps tests free of models: they pass a stub, or nil.
type SearchFunc func(query string, limit int, collections []string) ([]embeddings.SearchHit, error)

type searchInput struct {
	Query       string   `json:"query" jsonschema:"what to look for, in plain words, e.g. led a migration to Kubernetes"`
	Collections []string `json:"collections,omitempty" jsonschema:"limit to these collections; empty searches all"`
	Limit       int      `json:"limit,omitempty" jsonschema:"hits to return, 1–30 (default 10)"`
}

type searchOutput struct {
	Hits []embeddings.SearchHit `json:"hits" jsonschema:"references to rows (collection + key); read them with get_rows"`
}

var errSearchOff = errors.New("search by meaning is off or no embedding model is ready (Settings → Embeddings); use query_collection with ilike instead")

func addSemanticSearch(server *mcp.Server, deps Deps) {
	mcp.AddTool(server, &mcp.Tool{
		Name:        "semantic_search",
		Description: "Finds library rows by meaning, on this device (experience bullets, answered questions, projects, jobs…), when the exact words are unknown. Returns references; read the rows with get_rows.",
		Annotations: readOnlyTool,
	}, func(_ context.Context, _ *mcp.CallToolRequest, input searchInput) (*mcp.CallToolResult, searchOutput, error) {
		if deps.Search == nil {
			return nil, searchOutput{}, errSearchOff
		}
		limit := input.Limit
		if limit <= 0 {
			limit = 10
		}
		hits, err := deps.Search(input.Query, limit, input.Collections)
		if err != nil {
			return nil, searchOutput{}, err
		}
		if hits == nil {
			// The service returns nil (not an empty list) when embedding is off.
			return nil, searchOutput{}, errSearchOff
		}
		return nil, searchOutput{Hits: hits}, nil
	})
}
