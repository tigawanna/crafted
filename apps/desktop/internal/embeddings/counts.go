package embeddings

import (
	"context"

	"github.com/tigawanna/crafted/apps/desktop/internal/store"
)

// CollectionCount is one row of the settings page's collections table:
// "Experiences 10/40".
type CollectionCount struct {
	Collection string `json:"collection"`
	Label      string `json:"label"`
	Embedded   int    `json:"embedded"`
	Rows       int    `json:"rows"`
}

// counts reads the vector count per collection (for the active model and
// cut) and the row count beside it.
func (ix *Indexer) counts(ctx context.Context) ([]CollectionCount, error) {
	embedded, err := store.EmbeddingCounts(ctx, ix.opts.Store, ix.modelKey())
	if err != nil {
		return nil, err
	}
	out := make([]CollectionCount, 0, len(searchables))
	for _, config := range searchables {
		if !store.Searchable(ix.opts.Store, config.ID) {
			continue
		}
		rows, err := ix.opts.Store.Count(config.ID, nil)
		if err != nil {
			return nil, err
		}
		// A missing map key reads as the zero value, 0, which is right here.
		out = append(out, CollectionCount{
			Collection: config.ID, Label: config.Label, Embedded: embedded[config.ID], Rows: rows,
		})
	}
	return out, nil
}

// forgetAll deletes every vector, then asks for a pass to rebuild them.
func (ix *Indexer) forgetAll(ctx context.Context) error {
	if err := store.ForgetAllEmbeddings(ctx, ix.opts.Store); err != nil {
		return err
	}
	ix.Reindex()
	return nil
}
