package mcpserver

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"slices"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/tigawanna/crafted/apps/desktop/internal/store"
	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

const (
	defaultLimit = 50
	maxLimit     = 200
)

var readOnlyTool = &mcp.ToolAnnotations{ReadOnlyHint: true, OpenWorldHint: new(false)}

type collectionInfo struct {
	Name     string            `json:"name"`
	Rows     int               `json:"rows"`
	Writable bool              `json:"writable"`
	Fields   map[string]string `json:"fields" jsonschema:"field → type"`
}

type listCollectionsOutput struct {
	Collections []collectionInfo `json:"collections"`
}

type queryInput struct {
	Collection string         `json:"collection"`
	Where      map[string]any `json:"where,omitempty" jsonschema:"a filter: {field, op, value} with op eq, neq, gt, gte, lt, lte, in, like, ilike (% wildcards) or isNull; or {and: [filters]}, {or: [filters]}, {not: filter}. field may be a path into JSON, e.g. layout.experiences"`
	OrderBy    []es.OrderTerm `json:"orderBy,omitempty" jsonschema:"sort terms, e.g. [{field: updatedAt, desc: true}]"`
	Limit      int            `json:"limit,omitempty" jsonschema:"rows to return, 1–200 (default 50)"`
	Offset     int            `json:"offset,omitempty"`
}

type queryOutput struct {
	Total int              `json:"total" jsonschema:"rows matching the filter, before limit"`
	Rows  []map[string]any `json:"rows"`
}

type getRowsInput struct {
	Collection string   `json:"collection"`
	IDs        []string `json:"ids" jsonschema:"row ids, at most 200"`
}

type getRowsOutput struct {
	Rows    []map[string]any `json:"rows"`
	Missing []string         `json:"missing"`
}

func addReadTools(server *mcp.Server, deps Deps) {
	mcp.AddTool(server, &mcp.Tool{
		Name:        "list_collections",
		Description: "Lists the collections of the user's local CraVfted library (jobs, résumés, experiences and their bullets, skills, answered application questions, cover letters…) with row counts and each collection's fields. Call it first.",
		Annotations: readOnlyTool,
	}, func(_ context.Context, _ *mcp.CallToolRequest, _ struct{}) (*mcp.CallToolResult, listCollectionsOutput, error) {
		names, err := store.CollectionNames(deps.Store)
		if err != nil {
			return nil, listCollectionsOutput{}, err
		}
		out := listCollectionsOutput{Collections: make([]collectionInfo, 0, len(names))}
		for _, name := range names {
			count, err := deps.Store.Count(name, nil)
			if err != nil {
				return nil, listCollectionsOutput{}, fmt.Errorf("count %s: %w", name, err)
			}
			out.Collections = append(out.Collections, collectionInfo{
				Name: name, Rows: count, Writable: writable(name) == nil, Fields: deps.validator.types[name],
			})
		}
		return nil, out, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "query_collection",
		Description: "Reads rows of one collection with an optional filter, sort and page. Use list_collections for the fields.",
		Annotations: readOnlyTool,
	}, func(_ context.Context, _ *mcp.CallToolRequest, input queryInput) (*mcp.CallToolResult, queryOutput, error) {
		where, err := decodeFilter(input.Where)
		if err != nil {
			return nil, queryOutput{}, err
		}
		limit := input.Limit
		if limit <= 0 {
			limit = defaultLimit
		}
		limit = min(limit, maxLimit)
		total, err := deps.Store.Count(input.Collection, where)
		if err != nil {
			return nil, queryOutput{}, err
		}
		rows, err := deps.Store.Query(input.Collection, es.Query{Where: where, OrderBy: input.OrderBy, Limit: limit, Offset: max(input.Offset, 0)})
		if err != nil {
			return nil, queryOutput{}, err
		}
		out := queryOutput{Total: total, Rows: make([]map[string]any, 0, len(rows))}
		for _, row := range rows {
			out.Rows = append(out.Rows, forReading(row))
		}
		return nil, out, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "get_rows",
		Description: "Reads rows of one collection by id, e.g. the experiences and bullets a résumé's layout picks.",
		Annotations: readOnlyTool,
	}, func(_ context.Context, _ *mcp.CallToolRequest, input getRowsInput) (*mcp.CallToolResult, getRowsOutput, error) {
		if len(input.IDs) > maxLimit {
			return nil, getRowsOutput{}, fmt.Errorf("ask for at most %d ids", maxLimit)
		}
		out := getRowsOutput{Rows: []map[string]any{}, Missing: []string{}}
		for _, id := range slices.Compact(slices.Sorted(slices.Values(input.IDs))) {
			row, err := deps.Store.Get(input.Collection, id)
			if err != nil {
				return nil, getRowsOutput{}, err
			}
			if row == nil {
				out.Missing = append(out.Missing, id)
				continue
			}
			out.Rows = append(out.Rows, forReading(row))
		}
		return nil, out, nil
	})

	addSemanticSearch(server, deps)
}

// decodeFilter turns the agent's where object into es.Filter. Unknown keys
// are refused, so a misspelt "feild" is an error rather than "no filter".
func decodeFilter(where map[string]any) (*es.Filter, error) {
	if len(where) == 0 {
		return nil, nil
	}
	raw, err := json.Marshal(where)
	if err != nil {
		return nil, err
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	var filter es.Filter
	if err := decoder.Decode(&filter); err != nil {
		return nil, fmt.Errorf("where: %w", err)
	}
	return &filter, nil
}
