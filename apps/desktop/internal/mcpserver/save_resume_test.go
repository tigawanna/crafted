package mcpserver

import (
	"testing"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

const (
	expA    = "01940000-0000-7000-8000-00000000000a"
	expB    = "01940000-0000-7000-8000-00000000000b"
	bulletA = "01940000-0000-7000-8000-0000000000a1"
	bulletB = "01940000-0000-7000-8000-0000000000b1"
)

// seedLibrary adds two experiences with one bullet each.
func seedLibrary(t *testing.T, session *mcp.ClientSession) {
	t.Helper()
	experience := func(id, company string) map[string]any {
		return map[string]any{"type": "insert", "collection": "resumeExperience", "key": id, "row": map[string]any{
			"company": company, "role": "Engineer", "startDate": "2020", "endDate": "2023", "location": "Remote", "sortOrder": 0,
		}}
	}
	bullet := func(id, experienceID, text string) map[string]any {
		return map[string]any{"type": "insert", "collection": "resumeExperienceBullet", "key": id, "row": map[string]any{
			"experienceId": experienceID, "text": text, "sortOrder": 0,
		}}
	}
	mustCall(t, session, "write_rows", ops(
		experience(expA, "Acme"), experience(expB, "Globex"),
		bullet(bulletA, expA, "Cut p99 latency by 40%"), bullet(bulletB, expB, "Ran the on-call rota"),
	))
}

func TestSaveResumeBuildsFromTheLibrary(t *testing.T) {
	st := newTestStore(t)
	session := connect(t, Deps{Store: st})
	seedLibrary(t, session)
	job := mustCall(t, session, "save_job", map[string]any{"title": "Go Engineer", "company": "Initech", "description": "Go and Postgres."})

	out := mustCall(t, session, "save_resume", map[string]any{
		"name": "Go – Initech", "fullName": "Sam Doe", "headline": "Go Engineer", "jobId": job["jobId"],
		"summaryText": "Backend engineer who ships.",
		"experiences": []any{map[string]any{
			"id": expA, "bulletIds": []string{bulletA},
			// One new wording, one that already exists in another case/spacing.
			"newBullets": []string{"Moved billing to Postgres", "  cut P99 latency   by 40% "},
		}},
		"skillGroups": []any{map[string]any{"name": "Languages", "skills": []string{"Go", "SQL"}}},
	})
	resume, err := st.Get("resume", out["resumeId"].(string))
	if err != nil || resume == nil {
		t.Fatalf("résumé not stored: %v", err)
	}
	if resume["jobId"] != job["jobId"] || resume["templateId"] != "classic" || resume["userId"] != "" {
		t.Fatalf("résumé row: %v", resume)
	}
	layout := resume["layout"].(map[string]any)
	bullets := layout["experiences"].([]any)[0].(map[string]any)["bullets"].([]any)
	// bulletA once from bulletIds and once as the reused wording: same id.
	if len(bullets) != 3 || bullets[0] != bulletA || bullets[2] != bulletA {
		t.Fatalf("bullets: %v", bullets)
	}
	if count(t, st, "resumeExperienceBullet") != 3 || count(t, st, "resumeSkill") != 2 || count(t, st, "resumeSummary") != 1 {
		t.Fatal("want one new bullet (reused wording not duplicated), two skills, one summary")
	}
	if len(layout["sections"].([]any)) == 0 {
		t.Fatal("layout lost the page's default sections")
	}

	// A second résumé reuses the skills and group by name.
	mustCall(t, session, "save_resume", map[string]any{
		"name": "Again", "fullName": "Sam Doe", "headline": "x",
		"experiences": []any{map[string]any{"id": expB}},
		"skillGroups": []any{map[string]any{"name": "languages", "skills": []string{"go"}}},
	})
	if count(t, st, "resumeSkill") != 2 || count(t, st, "resumeSkillGroup") != 1 {
		t.Fatal("skills or groups were duplicated")
	}
}

func TestSaveResumeRefusesBadPicks(t *testing.T) {
	st := newTestStore(t)
	session := connect(t, Deps{Store: st})
	seedLibrary(t, session)
	base := func() map[string]any {
		return map[string]any{"name": "R", "fullName": "Sam", "headline": "x", "experiences": []any{map[string]any{"id": expA}}}
	}
	set := func(field string, value any) map[string]any {
		args := base()
		args[field] = value
		return args
	}
	cases := []struct {
		name string
		args map[string]any
		want string
	}{
		{"bullet from another experience", set("experiences", []any{map[string]any{"id": expA, "bulletIds": []string{bulletB}}}), "belongs to experience"},
		{"missing experience", set("experiences", []any{map[string]any{"id": "01940000-0000-7000-8000-0000000000ff", "newBullets": []string{"x"}}}), "no resumeExperience"},
		{"no experiences", set("experiences", []any{}), "at least one experience"},
		{"unknown template", set("templateId", "fancy"), "templateId"},
		{"missing job", set("jobId", "nope"), "no job"},
		{"missing project", set("projects", []string{"nope"}), "no resumeProject"},
		{"both summaries", set("summaryText", "x"), ""},
		{"missing required field", map[string]any{"name": "R", "experiences": []any{map[string]any{"id": expA}}}, "fullName"},
	}
	cases[6].args["summaryId"] = "s1"
	cases[6].want = "not both"
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			mustRefuse(t, session, "save_resume", tc.args, tc.want)
		})
	}
	if count(t, st, "resume") != 0 || count(t, st, "resumeExperienceBullet") != 2 {
		t.Fatal("a refused save_resume wrote rows")
	}
}
