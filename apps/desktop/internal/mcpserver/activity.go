package mcpserver

import (
	"context"
	"slices"
	"strings"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/tigawanna/crafted/apps/desktop/internal/store"
)

// ActivityEvent is the Wails event the window follows an agent by. main.go
// registers its payload type, so the page gets it typed.
const ActivityEvent = "agent:activity"

// What came of a tool call.
const (
	OutcomeDone     = "done"
	OutcomeRefused  = "refused"
	OutcomeFinished = "finished" // the agent said its whole task is done
)

// Activity is one finished tool call, as the window shows it.
type Activity struct {
	Client  string `json:"client"` // the agent's own name, e.g. claude-code
	Tool    string `json:"tool"`
	Outcome string `json:"outcome"`
	// Message is the refusal, or the agent's closing summary.
	Message string       `json:"message"`
	Writes  []writtenRow `json:"writes"`
	// Texts are the wordings this call added or changed, for the preview to
	// highlight. Empty for a new résumé, where everything is new.
	Texts []string `json:"texts"`
	At    int64    `json:"at"`
}

const (
	maxTexts      = 24
	maxTextLength = 400
)

// recorder collects what one tool call wrote. One goroutine runs a call from
// start to end, so it needs no mutex.
type recorder struct {
	writes  []writtenRow
	texts   []string
	summary string
}

// recorderKey is the context key. An unexported empty struct type can't
// collide with a key from another package.
type recorderKey struct{}

// recorderFrom returns the call's recorder, or a throwaway one when nobody is
// watching (the headless process), so tools record without checking.
func recorderFrom(ctx context.Context) *recorder {
	if r, ok := ctx.Value(recorderKey{}).(*recorder); ok {
		return r
	}
	return &recorder{}
}

// watchCalls reports every tool call to report once it is done. Middleware is
// a function that takes the next handler and returns one that wraps it, so
// this covers every tool, and any tool added later.
func watchCalls(report func(Activity)) mcp.Middleware {
	return func(next mcp.MethodHandler) mcp.MethodHandler {
		return func(ctx context.Context, method string, req mcp.Request) (mcp.Result, error) {
			call, ok := req.(*mcp.CallToolRequest)
			if !ok {
				return next(ctx, method, req)
			}
			rec := &recorder{}
			result, err := next(context.WithValue(ctx, recorderKey{}, rec), method, req)
			report(describeCall(call, rec, result, err))
			return result, err
		}
	}
}

func describeCall(call *mcp.CallToolRequest, rec *recorder, result mcp.Result, err error) Activity {
	activity := Activity{
		Client: clientName(call.Session), Tool: call.Params.Name, Outcome: OutcomeDone,
		// Never nil: a nil slice becomes null in JSON, and the page maps over these.
		Writes: append([]writtenRow{}, rec.writes...), Texts: append([]string{}, rec.texts...),
		At: time.Now().UnixMilli(),
	}
	if call.Params.Name == finishWorkTool {
		activity.Outcome, activity.Message = OutcomeFinished, rec.summary
	}
	if err != nil {
		activity.Outcome, activity.Message = OutcomeRefused, err.Error()
	} else if res, ok := result.(*mcp.CallToolResult); ok && res.IsError {
		activity.Outcome = OutcomeRefused
		for _, content := range res.Content {
			if text, ok := content.(*mcp.TextContent); ok {
				activity.Message = text.Text
				break
			}
		}
	}
	return activity
}

func clientName(session *mcp.ServerSession) string {
	if session == nil {
		return ""
	}
	params := session.InitializeParams()
	if params == nil || params.ClientInfo == nil {
		return ""
	}
	if params.ClientInfo.Title != "" {
		return params.ClientInfo.Title
	}
	return params.ClientInfo.Name
}

// printedFields narrows searchableFields to what a résumé prints, where the
// two differ: a résumé's name and description are private notes.
var printedFields = map[string][]string{"resume": {"fullName", "headline"}}

// noteTexts remembers the printed wording an op changed. before is nil for a
// new row.
func (b *batch) noteTexts(collection string, before, after map[string]any) {
	if collection == "resume" {
		if before == nil {
			b.newResume = true
			return
		}
		b.noteAddedPicks(before["layout"], after["layout"])
	}
	fields, ok := printedFields[collection]
	if !ok {
		fields = searchableFields[collection]
	}
	for _, field := range fields {
		text, _ := after[field].(string)
		if old, _ := before[field].(string); before != nil && old == text {
			continue
		}
		b.texts = append(b.texts, text)
	}
}

// noteAddedPicks remembers the wording of library rows a résumé picks now and
// didn't before.
func (b *batch) noteAddedPicks(before, after any) {
	had := map[string]bool{}
	for _, pick := range layoutPicks(before) {
		had[pick.Key] = true
	}
	for _, pick := range layoutPicks(after) {
		if had[pick.Key] {
			continue
		}
		// A missing row is checkRefs' business; here it just has no text.
		if row, err := b.lookup(pick.Collection, pick.Key); err == nil && row != nil {
			for _, field := range searchableFields[pick.Collection] {
				text, _ := row[field].(string)
				b.texts = append(b.texts, text)
			}
		}
	}
}

// layoutPicks lists every library row a résumé layout points at.
func layoutPicks(value any) []writtenRow {
	layout, _ := value.(map[string]any)
	var picks []writtenRow
	add := func(collection string, ids ...string) {
		for _, id := range ids {
			picks = append(picks, writtenRow{Collection: collection, Key: id})
		}
	}
	for list, collection := range layoutLists {
		add(collection, stringsOf(layout[list])...)
	}
	for _, entry := range objectsOf(layout["experiences"]) {
		id, _ := entry["id"].(string)
		add("resumeExperience", id)
		add("resumeExperienceBullet", stringsOf(entry["bullets"])...)
	}
	for _, entry := range objectsOf(layout["skillGroups"]) {
		id, _ := entry["id"].(string)
		add("resumeSkillGroup", id)
		add("resumeSkill", stringsOf(entry["skills"])...)
	}
	return picks
}

// record hands a committed batch to the call's recorder.
func (b *batch) record() {
	rec := recorderFrom(b.ctx)
	for _, op := range b.ops {
		rec.writes = append(rec.writes, writtenRow{Type: opNames[op.Type], Collection: op.Collection, Key: op.Key})
	}
	if b.newResume {
		return
	}
	for _, text := range b.texts {
		text = strings.TrimSpace(text)
		if runes := []rune(text); len(runes) > maxTextLength {
			text = string(runes[:maxTextLength]) // cut by rune: a byte cut could split a character
		}
		if text == "" || len(rec.texts) == maxTexts || slices.Contains(rec.texts, text) {
			continue
		}
		rec.texts = append(rec.texts, text)
	}
}

var opNames = map[store.OpType]string{store.OpInsert: "insert", store.OpUpdate: "update", store.OpDelete: "delete"}
