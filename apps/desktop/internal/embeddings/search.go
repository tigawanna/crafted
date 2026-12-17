package embeddings

import (
	"context"
	"slices"
	"strings"

	"github.com/tigawanna/crafted/apps/desktop/internal/store"
	"github.com/tigawanna/crafted/apps/desktop/internal/telemetry"
)

// maxHits caps one search across all collections.
const maxHits = 30

// SearchHit is one semantic search result: a reference to a row, never the
// row itself, plus what the dropdown shows and the link it opens.
type SearchHit struct {
	Collection string  `json:"collection"`
	Label      string  `json:"label"`
	Key        string  `json:"key"`
	Title      string  `json:"title"`
	Subtitle   string  `json:"subtitle,omitempty"`
	Route      string  `json:"route"`
	Distance   float64 `json:"distance"`
}

// search embeds the query once and asks every searchable collection for its
// nearest rows, then keeps the closest overall. The store's Similar does the
// vec_distance_cosine scan; vectors of another length are skipped there.
func (ix *Indexer) search(ctx context.Context, query string, limit int) ([]SearchHit, error) {
	query = strings.TrimSpace(query)
	hits := []SearchHit{} // non-nil, so the frontend gets [] rather than null
	if query == "" {
		return hits, nil
	}
	limit = min(max(limit, 1), maxHits)
	defer telemetry.Begin("embeddings: search")()
	vector, err := ix.opts.Models.EmbedQuery(ctx, query)
	if err != nil {
		return nil, err
	}
	for _, config := range searchables {
		if !store.Searchable(ix.opts.Store, config.ID) {
			continue
		}
		matches, err := ix.opts.Store.Similar(config.ID, vector, limit)
		if err != nil {
			return nil, err
		}
		for _, match := range matches {
			hits = append(hits, SearchHit{
				Collection: config.ID,
				Label:      config.Label,
				Key:        match.Key,
				Title:      config.title(match.Row),
				Subtitle:   oneLine(field2text(match.Row[config.Subtitle]), 90),
				Route:      config.Route(match.Row),
				Distance:   match.Distance,
			})
		}
	}
	// slices.SortFunc takes a comparison func: negative means a sorts first.
	slices.SortFunc(hits, func(a, b SearchHit) int {
		switch {
		case a.Distance < b.Distance:
			return -1
		case a.Distance > b.Distance:
			return 1
		}
		return 0
	})
	return hits[:min(limit, len(hits))], nil
}
