package mcpserver

import (
	"context"
	"fmt"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

const (
	finishWorkTool   = "finish_work"
	maxSummaryLength = 200
)

type finishWorkInput struct {
	Summary string `json:"summary" jsonschema:"one short sentence on what you changed, for the user"`
}

type finishWorkOutput struct {
	Shown bool `json:"shown"`
}

// addFinishWork: MCP has no "the agent is done" message, so without this the
// window can only guess from a pause in the calls.
func addFinishWork(server *mcp.Server) {
	mcp.AddTool(server, &mcp.Tool{
		Name:        finishWorkTool,
		Description: "Tells the user in the app that you are done. Call it once, after your last change, with one short sentence on what you changed. It writes nothing.",
		Annotations: &mcp.ToolAnnotations{ReadOnlyHint: true, OpenWorldHint: new(false)},
	}, func(ctx context.Context, _ *mcp.CallToolRequest, input finishWorkInput) (*mcp.CallToolResult, finishWorkOutput, error) {
		summary := strings.TrimSpace(input.Summary)
		if summary == "" {
			return nil, finishWorkOutput{}, fmt.Errorf("summary can't be empty")
		}
		if runes := []rune(summary); len(runes) > maxSummaryLength {
			summary = string(runes[:maxSummaryLength]) + "…"
		}
		recorderFrom(ctx).summary = summary
		return nil, finishWorkOutput{Shown: true}, nil
	})
}
