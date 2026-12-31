package mcpserver

import (
	"context"
	"fmt"
	"maps"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

const maxOps = 200

type writeOp struct {
	Type       string         `json:"type" jsonschema:"insert, update or delete"`
	Collection string         `json:"collection" jsonschema:"collection name, as list_collections gives it"`
	Key        string         `json:"key,omitempty" jsonschema:"the row id: required for update and delete; optional for insert (a new UUID, so later ops in this call can point at the row)"`
	Row        map[string]any `json:"row,omitempty" jsonschema:"insert: the row's fields; update: only the fields to change. Leave out id, userId, createdAt, updatedAt, searchableText and embedding fields: the app sets them"`
}

type writeRowsInput struct {
	Ops []writeOp `json:"ops" jsonschema:"the writes, applied in order as one transaction"`
}

type writtenRow struct {
	Type       string `json:"type"`
	Collection string `json:"collection"`
	Key        string `json:"key"`
}

type writeRowsOutput struct {
	Written []writtenRow `json:"written"`
}

const writeRowsDescription = `Writes rows to the user's library as events, the same events the app writes.
Every row is checked against the app's own row schema before anything is saved:
unknown fields, wrong types, missing required fields, ids that point at missing
rows, or a résumé layout that picks a bullet from another experience reject the
whole call, and nothing is written. Fix the error and send the call again.
Call list_collections first for each collection's fields. Prefer save_job and
save_resume for jobs and résumés. settings and the assistant's chat history are
read-only.`

func addWriteRows(server *mcp.Server, deps Deps) {
	mcp.AddTool(server, &mcp.Tool{
		Name:        "write_rows",
		Description: writeRowsDescription,
		Annotations: &mcp.ToolAnnotations{DestructiveHint: new(true), OpenWorldHint: new(false)},
	}, func(ctx context.Context, _ *mcp.CallToolRequest, input writeRowsInput) (*mcp.CallToolResult, writeRowsOutput, error) {
		if len(input.Ops) == 0 || len(input.Ops) > maxOps {
			return nil, writeRowsOutput{}, fmt.Errorf("send between 1 and %d ops", maxOps)
		}
		b := newBatch(ctx, deps.Store, deps.validator)
		output := writeRowsOutput{Written: make([]writtenRow, 0, len(input.Ops))}
		// range over a slice gives the index too; i+1 makes errors read
		// "op 1", "op 2" for the agent.
		for i, op := range input.Ops {
			key, err := applyOp(b, op)
			if err != nil {
				return nil, writeRowsOutput{}, fmt.Errorf("op %d: %w", i+1, err)
			}
			output.Written = append(output.Written, writtenRow{Type: op.Type, Collection: op.Collection, Key: key})
		}
		if err := b.commit(); err != nil {
			return nil, writeRowsOutput{}, fmt.Errorf("nothing was written: %w", err)
		}
		return nil, output, nil
	})
}

func applyOp(b *batch, op writeOp) (string, error) {
	switch op.Type {
	case "insert":
		fields := op.Row
		if op.Key != "" {
			if id, ok := fields["id"]; ok && id != op.Key {
				return "", fmt.Errorf("key %s and row.id %v differ", op.Key, id)
			}
			fields = withID(fields, op.Key)
		}
		return b.insert(op.Collection, fields)
	case "update":
		if op.Key == "" {
			return "", fmt.Errorf("update needs a key")
		}
		if len(op.Row) == 0 {
			return "", fmt.Errorf("update needs at least one field in row")
		}
		return op.Key, b.update(op.Collection, op.Key, op.Row)
	case "delete":
		if op.Key == "" {
			return "", fmt.Errorf("delete needs a key")
		}
		return op.Key, b.remove(op.Collection, op.Key)
	default:
		return "", fmt.Errorf("type must be insert, update or delete, not %q", op.Type)
	}
}

// withID returns a copy of fields with id set, leaving the caller's map alone.
func withID(fields map[string]any, id string) map[string]any {
	out := maps.Clone(fields)
	if out == nil {
		out = map[string]any{}
	}
	out["id"] = id
	return out
}
