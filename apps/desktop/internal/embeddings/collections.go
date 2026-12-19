package embeddings

import (
	"fmt"
	"net/url"
	"strings"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// searchable is one collection the indexer embeds and Search looks in. It
// mirrors packages/ui/src/dashboard-home/search/collections.ts, which does
// the same for keyword search, so both read the same fields of a row.
type searchable struct {
	ID    string
	Label string
	// Fields are joined, in order, into the text that gets embedded.
	Fields []string
	// Title names a hit; the first non-empty field wins.
	Title []string
	// Subtitle is a second line under the title (may be empty).
	Subtitle string
	// Route builds the link a hit opens. Rows with a detail page link to it;
	// list-only pages get open=<id>, which opens that row's edit sheet.
	Route func(row es.Payload) string
}

// searchables is a package-level slice literal: built once when the package
// loads, then only read, so it needs no lock.
var searchables = []searchable{
	{ID: "resume", Label: "Resumes", Fields: []string{"name", "fullName", "headline", "description"},
		Title: []string{"name", "fullName"}, Subtitle: "headline", Route: detail("/resumes/")},
	{ID: "job", Label: "Jobs", Fields: []string{"title", "company", "location", "description", "notes"},
		Title: []string{"title", "company"}, Subtitle: "company", Route: detail("/jobs/")},
	{ID: "resumeExperience", Label: "Experiences", Fields: []string{"role", "company", "location"},
		Title: []string{"role", "company"}, Subtitle: "company", Route: detail("/experiences/")},
	{ID: "resumeExperienceBullet", Label: "Bullets", Fields: []string{"text"},
		Title: []string{"text"}, Route: bulletRoute},
	{ID: "resumeProject", Label: "Projects", Fields: []string{"name", "description", "tech"},
		Title: []string{"name"}, Route: openIn("/resume-projects")},
	{ID: "resumeEducation", Label: "Education", Fields: []string{"degree", "field", "school", "description"},
		Title: []string{"degree", "school"}, Subtitle: "school", Route: openIn("/education")},
	{ID: "resumeSkillGroup", Label: "Skill groups", Fields: []string{"name"},
		Title: []string{"name"}, Route: openIn("/skill-groups")},
	{ID: "resumeSummary", Label: "Summaries", Fields: []string{"text"},
		Title: []string{"text"}, Route: openIn("/summaries")},
	{ID: "resumeTalk", Label: "Talks", Fields: []string{"title", "event", "description"},
		Title: []string{"title"}, Subtitle: "event", Route: openIn("/talks")},
	{ID: "resumeNote", Label: "Notes", Fields: []string{"label", "text"},
		Title: []string{"label", "text"}, Route: openIn("/notes")},
	{ID: "coverLetter", Label: "Cover letters", Fields: []string{"title", "body"},
		Title: []string{"title"}, Route: detail("/cover-letters/")},
	{ID: "applicationAnswer", Label: "Application answers", Fields: []string{"question", "answer"},
		Title: []string{"question"}, Route: answerRoute},
}

// searchableByID finds a collection's config. The bool is the "comma ok"
// result: false when id isn't searchable.
func searchableByID(id string) (searchable, bool) {
	for _, item := range searchables {
		if item.ID == id {
			return item, true
		}
	}
	return searchable{}, false
}

// document is the row in EmbeddingGemma's document format, split in two:
// prefix is "title: <title> | text: " and body is the other fields. The
// indexer chunks body and puts prefix in front of every chunk, so each
// chunk carries the row's title. The title is the first non-empty Title
// field when it is one of several Fields; a collection with a single field
// (bullets, summaries) has no separate title, so it gets "none", as
// Google's model card says. Shared search spec: local-rag-evals/SPEC.md
// (about 2 points of nDCG@10 over raw text). Both are "" when the row has
// nothing to embed. Go functions can return several values; callers take
// them with `prefix, body := c.document(row)`.
func (c searchable) document(row es.Payload) (prefix, body string) {
	titleField := ""
	if len(c.Fields) > 1 {
		for _, field := range c.Title {
			if field2text(row[field]) != "" {
				titleField = field
				break
			}
		}
	}
	parts := make([]string, 0, len(c.Fields))
	for _, field := range c.Fields {
		if field == titleField {
			continue
		}
		if value := field2text(row[field]); value != "" {
			parts = append(parts, value)
		}
	}
	if len(parts) == 0 && titleField == "" {
		return "", "" // nothing to embed; the indexer skips the row
	}
	return documentPrefix(field2text(row[titleField])), strings.Join(parts, "\n")
}

// text is the whole document, unchunked: what the content hash covers, so
// any change to the title or the body re-embeds the row.
func (c searchable) text(row es.Payload) string {
	prefix, body := c.document(row)
	return prefix + body
}

// documentPrefix is the document format's head. Queries get their own
// prefix in embedLocked ("task: search result | query: ").
func documentPrefix(title string) string {
	if title == "" {
		title = "none"
	}
	return "title: " + title + " | text: "
}

// title is the first non-empty title field, cut to one line.
func (c searchable) title(row es.Payload) string {
	for _, field := range c.Title {
		if value := field2text(row[field]); value != "" {
			return oneLine(value, 90)
		}
	}
	return field2text(row["id"])
}

// field2text renders one payload value. A type switch picks a branch by the
// dynamic type stored in the `any`; JSON numbers arrive as float64.
func field2text(value any) string {
	switch typed := value.(type) {
	case nil:
		return ""
	case string:
		return strings.TrimSpace(typed)
	case float64, int64, int, bool:
		return fmt.Sprint(typed)
	default:
		return "" // nested JSON (layouts, link lists) isn't worth embedding
	}
}

// oneLine collapses whitespace and cuts to max runes, with an ellipsis.
func oneLine(text string, max int) string {
	text = strings.Join(strings.Fields(text), " ")
	// Converting to []rune counts characters, not bytes, so a cut never
	// lands inside a multi-byte letter such as é.
	runes := []rune(text)
	if len(runes) <= max {
		return text
	}
	return string(runes[:max-1]) + "…"
}

// detail returns a Route func for a page with a detail route. Returning a
// func literal that uses prefix makes a closure: each call to detail gets
// its own prefix.
func detail(prefix string) func(es.Payload) string {
	return func(row es.Payload) string {
		return prefix + url.PathEscape(field2text(row["id"]))
	}
}

// openIn returns a Route func for a list-only page: open=<id> opens the row.
func openIn(path string) func(es.Payload) string {
	return func(row es.Payload) string {
		return path + "?open=" + url.QueryEscape(field2text(row["id"]))
	}
}

// answerRoute filters the answers page to this question: answers are edited
// inline, so there is no sheet for open=<id> to open.
func answerRoute(row es.Payload) string {
	return "/application-answers?q=" + url.QueryEscape(oneLine(field2text(row["question"]), 60))
}

// bulletRoute opens the experience a bullet belongs to.
func bulletRoute(row es.Payload) string {
	if experience := field2text(row["experienceId"]); experience != "" {
		return "/experiences/" + url.PathEscape(experience)
	}
	return "/experiences"
}
