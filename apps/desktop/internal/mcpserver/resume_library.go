package mcpserver

import (
	"regexp"
	"strings"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

var spaces = regexp.MustCompile(`\s+`)

// norm is the page's library key (@repo/isomorphic/library/keys): trimmed,
// inner whitespace collapsed, lower case. Two texts with the same norm are
// the same library item, so a résumé reuses it instead of adding a copy.
func norm(text string) string {
	return strings.ToLower(spaces.ReplaceAllString(strings.TrimSpace(text), " "))
}

// rowsWhere reads one collection with a single equality filter.
func (b *batch) rowsWhere(collection, field string, value any) ([]map[string]any, error) {
	rows, err := b.store.Query(collection, es.Query{Where: &es.Filter{Field: field, Op: es.OpEq, Value: value}})
	if err != nil {
		return nil, err
	}
	out := make([]map[string]any, 0, len(rows))
	for _, row := range rows {
		out = append(out, row)
	}
	return out, nil
}

// bulletIDs returns the library bullets for these texts under one
// experience, adding the wording it doesn't have yet (the page's
// resolveBulletIds).
func (b *batch) bulletIDs(experienceID string, texts []string) ([]string, error) {
	existing, err := b.rowsWhere("resumeExperienceBullet", "experienceId", experienceID)
	if err != nil {
		return nil, err
	}
	byText := map[string]string{}
	for _, bullet := range existing {
		text, _ := bullet["text"].(string)
		id, _ := bullet["id"].(string)
		byText[norm(text)] = id
	}
	ids := []string{}
	for _, text := range texts {
		key := norm(text)
		if key == "" {
			continue
		}
		id, ok := byText[key]
		if !ok {
			id, err = b.insert("resumeExperienceBullet", map[string]any{
				"experienceId": experienceID,
				"text":         strings.TrimSpace(text),
				"sortOrder":    len(byText),
			})
			if err != nil {
				return nil, err
			}
			byText[key] = id
		}
		ids = append(ids, id)
	}
	return ids, nil
}

// libraryItem finds a row of collection whose name has this norm, or adds
// one (the page's resolveSkillIds / resolveSkillGroup). ilike narrows the
// read in SQL; the norm comparison then settles it, since ilike treats % and
// _ as wildcards and doesn't collapse spaces.
func (b *batch) libraryItem(collection, name string, extra map[string]any) (string, error) {
	wanted := norm(name)
	matches, err := b.store.Query(collection, es.Query{Where: &es.Filter{Field: "name", Op: es.OpILike, Value: strings.TrimSpace(name)}})
	if err != nil {
		return "", err
	}
	for _, row := range matches {
		if text, _ := row["name"].(string); norm(text) == wanted {
			id, _ := row["id"].(string)
			return id, nil
		}
	}
	for _, row := range b.rows[collection] {
		if text, _ := row["name"].(string); norm(text) == wanted {
			id, _ := row["id"].(string)
			return id, nil
		}
	}
	fields := map[string]any{"name": strings.TrimSpace(name), "sortOrder": 0}
	for field, value := range extra {
		fields[field] = value
	}
	return b.insert(collection, fields)
}
