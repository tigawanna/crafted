package mcpserver

import (
	"slices"
	"testing"

	"github.com/google/uuid"
)

// watched connects a client to a server that reports activity. The reports
// arrive before the client gets its answer, so reading them needs no waiting.
func watched(t *testing.T) (func(tool string, args any) Activity, func() []Activity) {
	t.Helper()
	var seen []Activity
	session := connect(t, Deps{Store: newTestStore(t), OnActivity: func(a Activity) { seen = append(seen, a) }})
	run := func(tool string, args any) Activity {
		t.Helper()
		before := len(seen)
		_, _ = call(t, session, tool, args)
		if len(seen) != before+1 {
			t.Fatalf("%s reported %d times, want once", tool, len(seen)-before)
		}
		return seen[len(seen)-1]
	}
	return run, func() []Activity { return seen }
}

func TestActivityNamesWhatChanged(t *testing.T) {
	run, _ := watched(t)
	experience, bullet, project := uuid.NewString(), uuid.NewString(), uuid.NewString()
	run("write_rows", ops(
		map[string]any{"type": "insert", "collection": "resumeExperience", "key": experience, "row": map[string]any{
			"company": "Acme", "role": "Engineer", "location": "", "startDate": "2020", "endDate": "", "sortOrder": 0}},
		map[string]any{"type": "insert", "collection": "resumeExperienceBullet", "key": bullet, "row": map[string]any{
			"experienceId": experience, "text": "Built things.", "sortOrder": 0}},
		map[string]any{"type": "insert", "collection": "resumeProject", "key": project, "row": map[string]any{
			"name": "ledger-lite", "description": "A ledger.", "tech": "Go", "url": "", "homepageUrl": "", "sortOrder": 0}},
	))

	created := run("save_resume", map[string]any{"name": "Private name", "fullName": "Amara Okafor", "headline": "Engineer",
		"experiences": []any{map[string]any{"id": experience, "bulletIds": []any{bullet}}}})
	if created.Client != "test-client" || created.Outcome != OutcomeDone || len(created.Texts) != 0 {
		t.Fatalf("a new résumé highlights nothing: %+v", created)
	}
	resume := created.Writes[len(created.Writes)-1]
	if resume.Collection != "resume" || resume.Type != "insert" {
		t.Fatalf("writes = %+v", created.Writes)
	}

	edited := run("write_rows", ops(map[string]any{"type": "update", "collection": "resumeExperienceBullet", "key": bullet,
		"row": map[string]any{"text": "Built better things."}}))
	if !slices.Equal(edited.Texts, []string{"Built better things."}) {
		t.Fatalf("texts = %q", edited.Texts)
	}

	// Only what the résumé prints: not its private name, nor an unchanged field.
	details := run("write_rows", ops(map[string]any{"type": "update", "collection": "resume", "key": resume.Key,
		"row": map[string]any{"name": "Other private name", "fullName": "Amara Okafor", "headline": "Lead"}}))
	if !slices.Equal(details.Texts, []string{"Lead"}) {
		t.Fatalf("texts = %q", details.Texts)
	}

	layout := map[string]any{"projects": []any{project}, "experiences": []any{map[string]any{"id": experience, "bullets": []any{bullet}}}}
	for _, list := range []string{"skillGroups", "education", "talks", "contacts", "links", "summaries", "notes", "certifications", "volunteers", "languages"} {
		layout[list] = []any{}
	}
	picked := run("write_rows", ops(map[string]any{"type": "update", "collection": "resume", "key": resume.Key, "row": map[string]any{"layout": layout}}))
	if picked.Outcome != OutcomeDone || !slices.Equal(picked.Texts, []string{"ledger-lite", "A ledger."}) {
		t.Fatalf("adding a project: %+v", picked)
	}
}

func TestActivityReportsRefusalsReadsAndTheEnd(t *testing.T) {
	run, _ := watched(t)
	refused := run("write_rows", ops(insertOp("job", map[string]any{"title": 1})))
	if refused.Outcome != OutcomeRefused || refused.Message == "" || len(refused.Writes) != 0 {
		t.Fatalf("refused = %+v", refused)
	}
	if read := run("list_collections", map[string]any{}); read.Outcome != OutcomeDone || read.Writes == nil || len(read.Writes) != 0 {
		t.Fatalf("read = %+v", read)
	}
	if done := run("finish_work", map[string]any{"summary": " Rewrote the summary. "}); done.Outcome != OutcomeFinished || done.Message != "Rewrote the summary." {
		t.Fatalf("finished = %+v", done)
	}
}
