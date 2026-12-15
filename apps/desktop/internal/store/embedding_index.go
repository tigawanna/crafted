package store

import (
	"context"
	"fmt"
	"time"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// The embeddings indexer (internal/embeddings) keeps store_embeddings in step
// with the rows. Everything it needs from the store is here, as package-level
// functions rather than methods: Wails binds every exported method of a
// registered service to JavaScript, and the frontend has no business writing
// index state. A plain function taking *Service stays Go-only.

// embeddingStateTable records what each vector was made from; see local.sql.
const embeddingStateTable = "store_embedding_state"

// EmbeddingState is what one stored vector was made from.
type EmbeddingState struct {
	Model       string
	ContentHash string
}

// OnChange registers fn to run after every committed change, local or pulled,
// alongside the store:changed event. Call it once, before the app runs. fn
// runs on the engine's goroutine, so it must return quickly: the indexer
// only drops the change into a channel.
func OnChange(s *Service, fn func(es.Change)) {
	s.onChange = fn
}

// IsOpen reports whether the frontend has opened the library yet. The
// indexer waits for it before its first pass.
func IsOpen(s *Service) bool {
	_, err := s.current()
	return err == nil
}

// EmbeddingStates returns, for one collection, what each stored vector was
// made from, keyed by row key.
func EmbeddingStates(ctx context.Context, s *Service, collection string) (map[string]EmbeddingState, error) {
	db, err := s.current()
	if err != nil {
		return nil, err
	}
	rows, err := db.pool.QueryContext(ctx, `SELECT row_key, model, content_hash FROM `+embeddingStateTable+`
WHERE collection_id = ?`, collection)
	if err != nil {
		return nil, fmt.Errorf("store: embedding state of %s: %w", collection, err)
	}
	// defer rows.Close() frees the connection even if a Scan below fails.
	defer rows.Close()
	states := map[string]EmbeddingState{}
	for rows.Next() {
		var key string
		var state EmbeddingState
		if err := rows.Scan(&key, &state.Model, &state.ContentHash); err != nil {
			return nil, err
		}
		states[key] = state
	}
	return states, rows.Err()
}

// SaveEmbedding stores one row's vector and what it was made from, in one
// transaction, so a vector never exists without its state or the other way
// round.
func SaveEmbedding(ctx context.Context, s *Service, collection, key string, state EmbeddingState, vector []float32) error {
	db, _, err := s.table(collection)
	if err != nil {
		return err
	}
	text, err := vectorText(vector)
	if err != nil {
		return err
	}
	tx, err := db.pool.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	// Rollback after a Commit is a no-op, so deferring it covers every early
	// return without undoing a successful commit.
	defer func() { _ = tx.Rollback() }()
	if _, err := tx.ExecContext(ctx, `INSERT INTO `+embeddingsTable+`
  (collection_id, row_key, dims, embedding) VALUES (?, ?, ?, vec_f32(?))
  ON CONFLICT (collection_id, row_key) DO UPDATE
  SET dims = excluded.dims, embedding = excluded.embedding`,
		collection, key, len(vector), text); err != nil {
		return fmt.Errorf("store: save embedding: %w", err)
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO `+embeddingStateTable+`
  (collection_id, row_key, model, content_hash, embedded_at) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT (collection_id, row_key) DO UPDATE
  SET model = excluded.model, content_hash = excluded.content_hash, embedded_at = excluded.embedded_at`,
		collection, key, state.Model, state.ContentHash, time.Now().UnixMilli()); err != nil {
		return fmt.Errorf("store: save embedding state: %w", err)
	}
	return tx.Commit()
}

// ForgetEmbedding deletes one row's vector and state (the row was deleted,
// or its text became empty).
func ForgetEmbedding(ctx context.Context, s *Service, collection, key string) error {
	db, err := s.current()
	if err != nil {
		return err
	}
	for _, table := range []string{embeddingsTable, embeddingStateTable} {
		if _, err := db.pool.ExecContext(ctx, `DELETE FROM `+table+` WHERE collection_id = ? AND row_key = ?`, collection, key); err != nil {
			return fmt.Errorf("store: forget embedding: %w", err)
		}
	}
	return nil
}

// ForgetAllEmbeddings deletes every vector and its state, for "delete
// embeddings" on the settings page.
func ForgetAllEmbeddings(ctx context.Context, s *Service) error {
	db, err := s.current()
	if err != nil {
		return err
	}
	for _, table := range []string{embeddingsTable, embeddingStateTable} {
		if _, err := db.pool.ExecContext(ctx, `DELETE FROM `+table); err != nil {
			return fmt.Errorf("store: delete embeddings: %w", err)
		}
	}
	return nil
}

// EmbeddingCounts returns how many vectors each collection has for model.
func EmbeddingCounts(ctx context.Context, s *Service, model string) (map[string]int, error) {
	db, err := s.current()
	if err != nil {
		return nil, err
	}
	rows, err := db.pool.QueryContext(ctx, `SELECT collection_id, count(*) FROM `+embeddingStateTable+`
WHERE model = ? GROUP BY collection_id`, model)
	if err != nil {
		return nil, fmt.Errorf("store: embedding counts: %w", err)
	}
	defer rows.Close()
	counts := map[string]int{}
	for rows.Next() {
		var collection string
		var count int
		if err := rows.Scan(&collection, &count); err != nil {
			return nil, err
		}
		counts[collection] = count
	}
	return counts, rows.Err()
}

// Searchable reports whether collection is open and has a typed table, which
// Similar needs. The indexer skips any that isn't (a collection the
// frontend didn't open, or one stored as JSON).
func Searchable(s *Service, collection string) bool {
	db, err := s.current()
	if err != nil {
		return false
	}
	_, ok := db.typed[collection]
	return ok
}
