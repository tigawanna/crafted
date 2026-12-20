package mcpserver

import "fmt"

// foreignKeys are the fields that hold another row's id, by collection.
// A row may only point at a row that exists (in the database or earlier in
// the same batch).
var foreignKeys = map[string]map[string]string{
	"resume":                 {"jobId": "job"},
	"resumeExperienceBullet": {"experienceId": "resumeExperience"},
	"resumeEducationBullet":  {"educationId": "resumeEducation"},
	"coverLetter":            {"resumeId": "resume", "jobId": "job"},
	"applicationAnswer":      {"resumeId": "resume", "jobId": "job"},
}

// layoutLists are the résumé layout's plain id lists and what they pick.
var layoutLists = map[string]string{
	"education":      "resumeEducation",
	"projects":       "resumeProject",
	"talks":          "resumeTalk",
	"contacts":       "resumeContact",
	"links":          "resumeLink",
	"summaries":      "resumeSummary",
	"notes":          "resumeNote",
	"certifications": "resumeCertification",
	"volunteers":     "resumeVolunteer",
	"languages":      "resumeLanguage",
}

func (b *batch) checkRefs(collection, key string, row map[string]any) error {
	for field, target := range foreignKeys[collection] {
		id, _ := row[field].(string)
		if id == "" {
			continue // null / empty: no link
		}
		if err := b.mustExist(target, id); err != nil {
			return fmt.Errorf("%s/%s.%s: %w", collection, key, field, err)
		}
	}
	if collection == "resume" {
		if layout, ok := row["layout"].(map[string]any); ok {
			if err := b.checkLayout(layout); err != nil {
				return fmt.Errorf("resume/%s layout: %w", key, err)
			}
		}
	}
	return nil
}

func (b *batch) mustExist(collection, id string) error {
	row, err := b.lookup(collection, id)
	if err != nil {
		return err
	}
	if row == nil {
		return fmt.Errorf("no %s with id %s", collection, id)
	}
	return nil
}

// checkLayout checks every id a résumé layout picks, and that each picked
// bullet belongs to the experience it is listed under.
func (b *batch) checkLayout(layout map[string]any) error {
	for list, target := range layoutLists {
		for _, id := range stringsOf(layout[list]) {
			if err := b.mustExist(target, id); err != nil {
				return fmt.Errorf("%s: %w", list, err)
			}
		}
	}
	for _, entry := range objectsOf(layout["experiences"]) {
		experienceID, _ := entry["id"].(string)
		if err := b.mustExist("resumeExperience", experienceID); err != nil {
			return fmt.Errorf("experiences: %w", err)
		}
		for _, bulletID := range stringsOf(entry["bullets"]) {
			bullet, err := b.lookup("resumeExperienceBullet", bulletID)
			if err != nil {
				return err
			}
			if bullet == nil {
				return fmt.Errorf("experiences: no bullet with id %s", bulletID)
			}
			if bullet["experienceId"] != experienceID {
				return fmt.Errorf("experiences: bullet %s belongs to experience %v, not %s", bulletID, bullet["experienceId"], experienceID)
			}
		}
	}
	for _, entry := range objectsOf(layout["skillGroups"]) {
		groupID, _ := entry["id"].(string)
		if err := b.mustExist("resumeSkillGroup", groupID); err != nil {
			return fmt.Errorf("skillGroups: %w", err)
		}
		for _, skillID := range stringsOf(entry["skills"]) {
			if err := b.mustExist("resumeSkill", skillID); err != nil {
				return fmt.Errorf("skillGroups: %w", err)
			}
		}
	}
	return nil
}

// stringsOf and objectsOf read JSON arrays decoded into `any`. A type switch
// would work too; the comma-ok assertions just skip what doesn't fit, since
// the schema check already ran.
func stringsOf(value any) []string {
	items, _ := value.([]any)
	out := make([]string, 0, len(items))
	for _, item := range items {
		if text, ok := item.(string); ok {
			out = append(out, text)
		}
	}
	return out
}

func objectsOf(value any) []map[string]any {
	items, _ := value.([]any)
	out := make([]map[string]any, 0, len(items))
	for _, item := range items {
		if object, ok := item.(map[string]any); ok {
			out = append(out, object)
		}
	}
	return out
}
