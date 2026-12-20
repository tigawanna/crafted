package mcpserver

import (
	"fmt"
	"slices"
	"strings"
)

// ownedFields are set by the app on every write, never by an agent: ids are
// generated (an agent may pick an insert's id only to link rows in the same
// batch), timestamps come from the clock, userId is stamped at sync, and
// searchableText / embeddings are derived from the row's text.
var ownedFields = []string{"userId", "createdAt", "updatedAt", "searchableText", "embedding", "embeddingModel"}

// hiddenOnRead are dropped from rows an agent reads: vectors are noise and
// searchableText repeats the row.
var hiddenOnRead = []string{"embedding", "embeddingModel", "searchableText"}

// readOnly are collections agents may read but not write: the assistant's own
// chat history and the app settings (which hold the AI API key).
var readOnly = []string{"settings", "resumeAiChat", "resumeAiConversation", "resumeAiMessage"}

// secretFields never leave the app, whatever the collection.
var secretFields = []string{"aiApiKey"}

func writable(collection string) error {
	if slices.Contains(readOnly, collection) {
		return fmt.Errorf("%s is read-only over MCP", collection)
	}
	return nil
}

func rejectOwned(fields map[string]any) error {
	for _, field := range ownedFields {
		if _, ok := fields[field]; ok {
			return fmt.Errorf("%q is set by the app; leave it out", field)
		}
	}
	return nil
}

// forReading is the copy of a row an agent sees.
func forReading(row map[string]any) map[string]any {
	out := make(map[string]any, len(row))
	for field, value := range row {
		if slices.Contains(hiddenOnRead, field) || slices.Contains(secretFields, field) {
			continue
		}
		out[field] = value
	}
	return out
}

// searchableFields is how the page builds each collection's searchableText
// (joinSearchable over these fields, in this order). Collections not listed
// join every text field except ids.
var searchableFields = map[string][]string{
	"resume":                 {"name", "fullName", "headline", "description"},
	"job":                    {"company", "title", "location", "payRate", "url", "notes", "description"},
	"resumeExperience":       {"company", "role", "location"},
	"resumeEducation":        {"school", "degree", "field"},
	"resumeProject":          {"name", "description", "url"},
	"resumeTalk":             {"title", "event", "description"},
	"resumeContact":          {"type", "value", "label"},
	"resumeLink":             {"label", "url"},
	"resumeNote":             {"label", "text"},
	"resumeSummary":          {"text"},
	"resumeExperienceBullet": {"text"},
	"resumeEducationBullet":  {"text"},
	"resumeSkill":            {"name"},
	"resumeSkillGroup":       {"name"},
	"applicationAnswer":      {"question", "answer"},
	"coverLetter":            {"title", "body"},
	"assistantSkill":         {"name", "body"},
	"savedProject":           {"name", "description", "tech"},
}

// searchableText mirrors the page's joinSearchable: trimmed, non-empty
// parts joined by one space.
func searchableText(collection string, row map[string]any) string {
	fields, ok := searchableFields[collection]
	if !ok {
		for field, value := range row {
			if _, isText := value.(string); isText && field != "id" && !strings.HasSuffix(field, "Id") && !slices.Contains(ownedFields, field) {
				fields = append(fields, field)
			}
		}
		slices.Sort(fields)
	}
	parts := make([]string, 0, len(fields))
	for _, field := range fields {
		// A type assertion with "comma ok": text is "" when the value isn't
		// a string (null, a number), instead of panicking.
		text, _ := row[field].(string)
		if trimmed := strings.TrimSpace(text); trimmed != "" {
			parts = append(parts, trimmed)
		}
	}
	return strings.Join(parts, " ")
}
