package mcpserver

import (
	"context"
	"fmt"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// saveJobInput is a job posting. The SDK turns the struct into the tool's
// schema: fields without omitempty are required, and the call is refused
// before the handler runs when one is missing or has the wrong type.
type saveJobInput struct {
	Title       string `json:"title" jsonschema:"the role, e.g. Senior Backend Engineer"`
	Company     string `json:"company" jsonschema:"the employer"`
	Description string `json:"description" jsonschema:"the full job description, as posted"`
	URL         string `json:"url,omitempty" jsonschema:"where the posting lives"`
	Location    string `json:"location,omitempty" jsonschema:"city, country or Remote"`
	PayRate     string `json:"payRate,omitempty" jsonschema:"pay as posted, e.g. $120k–$150k"`
	Notes       string `json:"notes,omitempty" jsonschema:"the user's own notes"`
	Status      string `json:"status,omitempty" jsonschema:"saved (default), applied, interviewing, offer, rejected or archived"`
}

type saveJobOutput struct {
	JobID string `json:"jobId"`
}

func addSaveJob(server *mcp.Server, deps Deps) {
	mcp.AddTool(server, &mcp.Tool{
		Name:        "save_job",
		Description: "Saves a job posting to the user's library and returns its jobId, for save_resume. Search the job collection first: if the posting is already saved, use its id instead.",
		Annotations: &mcp.ToolAnnotations{DestructiveHint: new(false), OpenWorldHint: new(false)},
	}, func(ctx context.Context, _ *mcp.CallToolRequest, input saveJobInput) (*mcp.CallToolResult, saveJobOutput, error) {
		for name, value := range map[string]string{"title": input.Title, "company": input.Company, "description": input.Description} {
			if strings.TrimSpace(value) == "" {
				return nil, saveJobOutput{}, fmt.Errorf("%s can't be empty", name)
			}
		}
		status := input.Status
		if status == "" {
			status = "saved"
		}
		b := newBatch(ctx, deps.Store, deps.validator)
		// The status enum, lengths and types are checked by the job schema
		// inside insert, exactly as the page's jobSchema would.
		id, err := b.insert("job", map[string]any{
			"title":       strings.TrimSpace(input.Title),
			"company":     strings.TrimSpace(input.Company),
			"description": strings.TrimSpace(input.Description),
			"url":         strings.TrimSpace(input.URL),
			"location":    strings.TrimSpace(input.Location),
			"payRate":     strings.TrimSpace(input.PayRate),
			"notes":       input.Notes,
			"status":      status,
			"appliedAt":   nil,
		})
		if err != nil {
			return nil, saveJobOutput{}, err
		}
		if err := b.commit(); err != nil {
			return nil, saveJobOutput{}, err
		}
		return nil, saveJobOutput{JobID: id}, nil
	})
}
