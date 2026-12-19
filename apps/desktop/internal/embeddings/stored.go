package embeddings

import (
	"context"

	"github.com/tigawanna/crafted/apps/desktop/internal/store"
	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// The Stored vectors tab: what the indexer has written, page by page, with a
// readable title per row and a way to drop one model's vectors.

// StoredVectorQuery is what the tab asks for. Struct tags (`json:"…"`) name
// the fields as the generated TypeScript sees them.
type StoredVectorQuery struct {
	Collection     string `json:"collection"`
	Model          string `json:"model"`
	Limit          int    `json:"limit"`
	Offset         int    `json:"offset"`
	IncludeVectors bool   `json:"includeVectors"`
}

// StoredVector is one row of the table.
type StoredVector struct {
	Collection string    `json:"collection"`
	Label      string    `json:"label"`
	Key        string    `json:"key"`
	Title      string    `json:"title"`
	Route      string    `json:"route,omitempty"`
	Model      string    `json:"model"`
	Dims       int       `json:"dims"`
	EmbeddedAt int64     `json:"embeddedAt"`
	Vector     []float32 `json:"vector,omitempty"`
}

// StoredVectorPage is one page plus the total for the pager.
type StoredVectorPage struct {
	Rows  []StoredVector `json:"rows"`
	Total int            `json:"total"`
}

// StoredVectorModel is one model key in the filter, with its vector count.
// Active marks the key the indexer writes now; the others are left over
// from an earlier model family.
type StoredVectorModel struct {
	Model  string `json:"model"`
	Rows   int    `json:"rows"`
	Active bool   `json:"active"`
}

// storedVectors reads one page, then names its rows with one query per
// collection on the page (an "in" filter over the page's keys), never one
// query per row.
func (ix *Indexer) storedVectors(ctx context.Context, query StoredVectorQuery) (StoredVectorPage, error) {
	items, total, err := store.StoredEmbeddings(ctx, ix.opts.Store, store.StoredEmbeddingFilter{
		Collection: query.Collection, Model: query.Model,
		Limit: query.Limit, Offset: query.Offset, IncludeVectors: query.IncludeVectors,
	})
	if err != nil {
		return StoredVectorPage{}, err
	}
	keys := map[string][]any{} // collection → keys on this page
	for _, item := range items {
		keys[item.Collection] = append(keys[item.Collection], item.Key)
	}
	rows := ix.rowsByKey(keys)
	out := make([]StoredVector, 0, len(items))
	for _, item := range items {
		vector := StoredVector{
			Collection: item.Collection, Label: item.Collection, Key: item.Key, Title: item.Key,
			Model: item.Model, Dims: item.Dims, EmbeddedAt: item.EmbeddedAt, Vector: item.Vector,
		}
		config, ok := searchableByID(item.Collection)
		if ok {
			vector.Label = config.Label
		}
		// A row may be gone (deleted since its last pass) or its collection
		// not open: keep the key as the title and leave the link out.
		if row, found := rows[item.Collection][item.Key]; ok && found {
			vector.Title = config.title(row)
			vector.Route = config.Route(row)
		}
		out = append(out, vector)
	}
	return StoredVectorPage{Rows: out, Total: total}, nil
}

// rowsByKey loads the named rows of each collection, keyed by id. A
// collection that can't be read is skipped: titles are a nicety here.
func (ix *Indexer) rowsByKey(keys map[string][]any) map[string]map[string]es.Payload {
	out := map[string]map[string]es.Payload{}
	for collection, ids := range keys {
		if !store.Searchable(ix.opts.Store, collection) {
			continue
		}
		rows, err := ix.opts.Store.Query(collection, es.Query{
			Where: &es.Filter{Field: "id", Op: es.OpIn, Value: ids},
		})
		if err != nil {
			continue
		}
		byKey := make(map[string]es.Payload, len(rows))
		for _, row := range rows {
			byKey[field2text(row["id"])] = row
		}
		out[collection] = byKey
	}
	return out
}

// storedModels lists the model keys with vectors, marking the active one.
func (ix *Indexer) storedModels(ctx context.Context) ([]StoredVectorModel, error) {
	counts, err := store.StoredModelCounts(ctx, ix.opts.Store)
	if err != nil {
		return nil, err
	}
	active := ix.modelKey()
	out := make([]StoredVectorModel, 0, len(counts))
	for _, count := range counts {
		out = append(out, StoredVectorModel{Model: count.Model, Rows: count.Rows, Active: count.Model == active})
	}
	return out, nil
}

// purgeModel drops one model key's vectors. Purging the active key means
// search finds less, so a pass starts at once to rebuild them; an old
// family's vectors are simply gone.
func (ix *Indexer) purgeModel(ctx context.Context, model string) error {
	if err := store.ForgetModelEmbeddings(ctx, ix.opts.Store, model); err != nil {
		return err
	}
	if model == ix.modelKey() {
		ix.Reindex()
	}
	return nil
}
