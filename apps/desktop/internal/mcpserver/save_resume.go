package mcpserver

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

type experiencePick struct {
	ID         string   `json:"id" jsonschema:"an existing resumeExperience id"`
	BulletIDs  []string `json:"bulletIds,omitempty" jsonschema:"existing bullets of this experience to show, in order"`
	NewBullets []string `json:"newBullets,omitempty" jsonschema:"new bullet wording for this experience; added to the library and shown after bulletIds. Wording that already exists is reused"`
}

type skillGroupPick struct {
	Name   string   `json:"name" jsonschema:"group heading, e.g. Languages; an existing group with this name is reused"`
	Skills []string `json:"skills" jsonschema:"skill names; existing skills with these names are reused, new ones added"`
}

type saveResumeInput struct {
	Name           string           `json:"name" jsonschema:"the résumé's name in the user's list, e.g. Backend – Acme"`
	FullName       string           `json:"fullName" jsonschema:"the candidate's name as printed"`
	Headline       string           `json:"headline" jsonschema:"one line under the name, e.g. Senior Go Engineer"`
	Description    string           `json:"description,omitempty" jsonschema:"a private note about this résumé"`
	TemplateID     string           `json:"templateId,omitempty" jsonschema:"classic (default), sidebar, accent or modern"`
	JobID          string           `json:"jobId,omitempty" jsonschema:"the job this résumé targets (save_job returns it)"`
	SummaryID      string           `json:"summaryId,omitempty" jsonschema:"an existing resumeSummary to show"`
	SummaryText    string           `json:"summaryText,omitempty" jsonschema:"a new summary, added to the library; use this or summaryId"`
	Experiences    []experiencePick `json:"experiences" jsonschema:"the experiences to show, in order"`
	SkillGroups    []skillGroupPick `json:"skillGroups,omitempty"`
	Education      []string         `json:"education,omitempty" jsonschema:"existing resumeEducation ids"`
	Projects       []string         `json:"projects,omitempty" jsonschema:"existing resumeProject ids"`
	Contacts       []string         `json:"contacts,omitempty" jsonschema:"existing resumeContact ids"`
	Links          []string         `json:"links,omitempty" jsonschema:"existing resumeLink ids"`
	Talks          []string         `json:"talks,omitempty" jsonschema:"existing resumeTalk ids"`
	Certifications []string         `json:"certifications,omitempty" jsonschema:"existing resumeCertification ids"`
	Languages      []string         `json:"languages,omitempty" jsonschema:"existing resumeLanguage ids"`
	Volunteers     []string         `json:"volunteers,omitempty" jsonschema:"existing resumeVolunteer ids"`
	Notes          []string         `json:"notes,omitempty" jsonschema:"existing resumeNote ids"`
}

type saveResumeOutput struct {
	ResumeID string `json:"resumeId"`
	Route    string `json:"route" jsonschema:"where the résumé opens in the app"`
}

const saveResumeDescription = `Creates a résumé from the user's library. A résumé picks existing library
items by id (experiences and which of their bullets, education, projects,
contacts…), so read them first with query_collection or semantic_search. New
wording (bullets, a summary, skills) is added to the library and reused when it
already exists. Every id is checked, each bullet must belong to its experience,
and the row must pass the app's résumé schema, or nothing is written.`

func addSaveResume(server *mcp.Server, deps Deps) {
	mcp.AddTool(server, &mcp.Tool{
		Name:        "save_resume",
		Description: saveResumeDescription,
		Annotations: &mcp.ToolAnnotations{DestructiveHint: new(false), OpenWorldHint: new(false)},
	}, func(ctx context.Context, _ *mcp.CallToolRequest, input saveResumeInput) (*mcp.CallToolResult, saveResumeOutput, error) {
		b := newBatch(ctx, deps.Store, deps.validator)
		id, err := buildResume(b, input)
		if err == nil {
			err = b.commit()
		}
		if err != nil {
			return nil, saveResumeOutput{}, fmt.Errorf("nothing was written: %w", err)
		}
		return nil, saveResumeOutput{ResumeID: id, Route: "/resumes/" + id}, nil
	})
}

func buildResume(b *batch, input saveResumeInput) (string, error) {
	if strings.TrimSpace(input.Name) == "" || strings.TrimSpace(input.FullName) == "" {
		return "", fmt.Errorf("name and fullName can't be empty")
	}
	if len(input.Experiences) == 0 {
		return "", fmt.Errorf("pick at least one experience")
	}
	if input.SummaryID != "" && input.SummaryText != "" {
		return "", fmt.Errorf("send summaryId or summaryText, not both")
	}
	template := input.TemplateID
	if template == "" {
		template = "classic"
	}
	if !slices.Contains(b.v.template, template) {
		return "", fmt.Errorf("templateId must be one of %v", b.v.template)
	}
	layout, err := b.pickLayout(input)
	if err != nil {
		return "", err
	}
	row := map[string]any{
		"name": strings.TrimSpace(input.Name), "fullName": strings.TrimSpace(input.FullName),
		"headline": strings.TrimSpace(input.Headline), "description": input.Description,
		"templateId": template, "layout": layout, "jobId": nil,
	}
	if input.JobID != "" {
		row["jobId"] = input.JobID // checked against the job collection at commit
	}
	return b.insert("resume", row)
}

// pickLayout starts from the page's emptyResumeLayout() and fills in the
// picks, adding new library rows (bullets, summary, skills) on the way.
func (b *batch) pickLayout(input saveResumeInput) (map[string]any, error) {
	var layout map[string]any
	if err := json.Unmarshal(b.v.layout, &layout); err != nil {
		return nil, err
	}
	experiences := []any{}
	for _, pick := range input.Experiences {
		added, err := b.bulletIDs(pick.ID, pick.NewBullets)
		if err != nil {
			return nil, err
		}
		experiences = append(experiences, map[string]any{"id": pick.ID, "bullets": anyList(append(slices.Clone(pick.BulletIDs), added...))})
	}
	layout["experiences"] = experiences

	groups := []any{}
	for _, pick := range input.SkillGroups {
		groupID, err := b.libraryItem("resumeSkillGroup", pick.Name, nil)
		if err != nil {
			return nil, err
		}
		skills := []string{}
		for _, name := range pick.Skills {
			if norm(name) == "" {
				continue
			}
			skillID, err := b.libraryItem("resumeSkill", name, map[string]any{"level": nil})
			if err != nil {
				return nil, err
			}
			skills = append(skills, skillID)
		}
		groups = append(groups, map[string]any{"id": groupID, "skills": anyList(skills)})
	}
	layout["skillGroups"] = groups

	summaries := []string{}
	switch {
	case input.SummaryID != "":
		summaries = append(summaries, input.SummaryID)
	case strings.TrimSpace(input.SummaryText) != "":
		id, err := b.insert("resumeSummary", map[string]any{"text": strings.TrimSpace(input.SummaryText), "sortOrder": 0})
		if err != nil {
			return nil, err
		}
		summaries = append(summaries, id)
	}
	layout["summaries"] = anyList(summaries)
	for list, ids := range map[string][]string{
		"education": input.Education, "projects": input.Projects, "contacts": input.Contacts,
		"links": input.Links, "talks": input.Talks, "certifications": input.Certifications,
		"languages": input.Languages, "volunteers": input.Volunteers, "notes": input.Notes,
	} {
		layout[list] = anyList(ids)
	}
	return layout, nil
}

// anyList turns []string into []any, the shape JSON arrays decode to, so the
// reference check reads Go-built and agent-sent layouts the same way.
func anyList(items []string) []any {
	out := make([]any, 0, len(items))
	for _, item := range items {
		out = append(out, item)
	}
	return out
}
