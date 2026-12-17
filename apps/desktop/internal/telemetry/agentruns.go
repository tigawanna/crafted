package telemetry

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// Agent runs are recorded by the page (packages/ai-chat agent trace
// middleware) and sent here, because the WebView can't write files. Each run
// goes two places:
//   - a JSONL file per day under agent-runs/, the full trace (tool arguments,
//     results, a trimmed copy of the chat) for reading later or handing to
//     an agent; and
//   - two tables in telemetry.db, the summary the Performance page queries.

// AgentRun is one chat() call, as the page's middleware saw it.
type AgentRun struct {
	RunID        string `json:"runId"`
	ThreadID     string `json:"threadId"`
	Agent        string `json:"agent"`
	Model        string `json:"model"`
	StartedAt    int64  `json:"startedAt"` // Unix ms
	DurationMs   int64  `json:"durationMs"`
	Outcome      string `json:"outcome"` // finished, aborted or error
	FinishReason string `json:"finishReason"`
	Error        string `json:"error"`
	ModelCalls   int    `json:"modelCalls"`
	// ToolCalls holds every call whose result landed in this run, plus the
	// calls this run asked the page to execute (Pending until the next run
	// carries their result).
	ToolCalls []AgentToolCall `json:"toolCalls"`
	// Messages is the conversation the run started from, trimmed: the first
	// and last tenth kept, the middle replaced by DroppedMessages.
	Messages        []TraceMessage `json:"messages"`
	DroppedMessages int            `json:"droppedMessages"`
}

// AgentToolCall is one tool call. Args and Result are already cut short by
// the page; Go cuts them again in case a caller forgets.
type AgentToolCall struct {
	ToolCallID string `json:"toolCallId"`
	Tool       string `json:"tool"`
	At         int64  `json:"at"` // Unix ms the model asked for it
	DurationMs int64  `json:"durationMs"`
	OK         bool   `json:"ok"`
	Pending    bool   `json:"pending"`
	Args       string `json:"args"`
	Result     string `json:"result"`
	Error      string `json:"error"`
}

// TraceMessage is one message of the trimmed chat.
type TraceMessage struct {
	Role  string `json:"role"`
	Text  string `json:"text"`
	Chars int    `json:"chars"` // length before trimming
}

// ToolHealth is one tool's record over the history window.
type ToolHealth struct {
	Tool        string  `json:"tool"`
	Calls       int     `json:"calls"`
	Errors      int     `json:"errors"`
	AvgMs       float64 `json:"avgMs"`
	MaxMs       int64   `json:"maxMs"`
	LastError   string  `json:"lastError"`
	LastErrorAt int64   `json:"lastErrorAt"`
}

// AgentHealth sums up the agent runs in the history window.
type AgentHealth struct {
	Runs          int          `json:"runs"`
	Errors        int          `json:"errors"`
	Aborted       int          `json:"aborted"`
	AvgDurationMs float64      `json:"avgDurationMs"`
	Tools         []ToolHealth `json:"tools"`
}

const maxTraceField = 4 << 10 // 4 KB per argument, result or error

func clip(text string) string {
	if len(text) <= maxTraceField {
		return text
	}
	return text[:maxTraceField] + "…"
}

// writeRunFile appends run to dir/YYYY-MM-DD.jsonl.
func writeRunFile(dir string, run AgentRun) error {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	line, err := json.Marshal(run)
	if err != nil {
		return err
	}
	day := time.UnixMilli(run.StartedAt).Format(time.DateOnly)
	file, err := os.OpenFile(filepath.Join(dir, day+".jsonl"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	// One Write of the whole line: O_APPEND makes each write land at the
	// end, so two runs finishing together never interleave their bytes.
	_, writeErr := file.Write(append(line, '\n'))
	closeErr := file.Close()
	if writeErr != nil {
		return writeErr
	}
	return closeErr
}

// pruneRunFiles deletes day files older than cutoff.
func pruneRunFiles(dir string, cutoff time.Time) error {
	entries, err := os.ReadDir(dir)
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return err
	}
	for _, entry := range entries {
		day, found := strings.CutSuffix(entry.Name(), ".jsonl")
		if !found {
			continue
		}
		date, err := time.ParseInLocation(time.DateOnly, day, time.Local)
		if err != nil || !date.AddDate(0, 0, 1).Before(cutoff) {
			continue
		}
		_ = os.Remove(filepath.Join(dir, entry.Name()))
	}
	return nil
}

func (d *db) saveRun(ctx context.Context, run AgentRun) error {
	tx, err := d.pool.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	failed := 0
	for _, call := range run.ToolCalls {
		if !call.Pending && !call.OK {
			failed++
		}
	}
	if _, err := tx.ExecContext(ctx, `INSERT OR REPLACE INTO agent_runs
(run_id, at, agent, model, outcome, finish_reason, duration_ms, model_calls, tool_calls, tool_errors, error)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		run.RunID, run.StartedAt, run.Agent, run.Model, run.Outcome, run.FinishReason,
		run.DurationMs, run.ModelCalls, len(run.ToolCalls), failed, clip(run.Error)); err != nil {
		return fmt.Errorf("telemetry: save run: %w", err)
	}
	for _, call := range run.ToolCalls {
		if call.Pending {
			continue // its result is recorded by the run that receives it
		}
		if _, err := tx.ExecContext(ctx, `INSERT OR REPLACE INTO agent_tool_calls
(run_id, tool_call_id, at, tool, ok, duration_ms, error) VALUES (?, ?, ?, ?, ?, ?, ?)`,
			run.RunID, call.ToolCallID, call.At, call.Tool, call.OK, call.DurationMs, clip(call.Error)); err != nil {
			return fmt.Errorf("telemetry: save tool call: %w", err)
		}
	}
	return tx.Commit()
}

func (d *db) agentHealth(ctx context.Context, since time.Time) (AgentHealth, error) {
	ms := since.UnixMilli()
	health := AgentHealth{Tools: []ToolHealth{}}
	var avg *float64 // a pointer scans SQL NULL (no runs) as nil
	if err := d.pool.QueryRowContext(ctx, `SELECT COUNT(*),
  COALESCE(SUM(outcome = 'error'), 0), COALESCE(SUM(outcome = 'aborted'), 0), AVG(duration_ms)
FROM agent_runs WHERE at >= ?`, ms).Scan(&health.Runs, &health.Errors, &health.Aborted, &avg); err != nil {
		return health, err
	}
	if avg != nil {
		health.AvgDurationMs = *avg
	}
	rows, err := d.pool.QueryContext(ctx, `SELECT tool, COUNT(*), SUM(ok = 0), AVG(duration_ms), MAX(duration_ms),
  COALESCE((SELECT error FROM agent_tool_calls e WHERE e.tool = c.tool AND e.ok = 0 AND e.at >= ? ORDER BY e.at DESC LIMIT 1), ''),
  COALESCE((SELECT MAX(at) FROM agent_tool_calls e WHERE e.tool = c.tool AND e.ok = 0 AND e.at >= ?), 0)
FROM agent_tool_calls c WHERE at >= ? GROUP BY tool ORDER BY SUM(ok = 0) DESC, COUNT(*) DESC`, ms, ms, ms)
	if err != nil {
		return health, err
	}
	defer rows.Close()
	for rows.Next() {
		var tool ToolHealth
		if err := rows.Scan(&tool.Tool, &tool.Calls, &tool.Errors, &tool.AvgMs, &tool.MaxMs, &tool.LastError, &tool.LastErrorAt); err != nil {
			return health, err
		}
		health.Tools = append(health.Tools, tool)
	}
	return health, rows.Err()
}

// clipRun applies the field caps to everything that came from the page.
func clipRun(run AgentRun) AgentRun {
	run.Error = clip(run.Error)
	for i := range run.ToolCalls {
		call := &run.ToolCalls[i] // a pointer into the slice, so edits stick
		call.Args = clip(call.Args)
		call.Result = clip(call.Result)
		call.Error = clip(call.Error)
	}
	for i := range run.Messages {
		run.Messages[i].Text = clip(run.Messages[i].Text)
	}
	return run
}
