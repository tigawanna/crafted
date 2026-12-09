package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// Embeddings use Turso's built-in vector functions: vector32('[...]') packs a
// JSON array into a float32 BLOB (4 bytes per number) and vector_distance_cos
// compares two of them. Plain SQLite has neither; this file is why the store
// runs on tursogo.
//
// Embeddings are derived data, so they live in their own local table and never
// enter the event log or sync. Each device rebuilds them from the rows it has.
const embeddingsTable = "store_embeddings"

// maxSimilar caps one search so a bad limit can't load a whole collection.
const maxSimilar = 100

// Match is one Similar result. Distance is cosine distance: 0 means the same
// direction, 1 unrelated, 2 opposite.
type Match struct {
	Key      string     `json:"key"`
	Distance float64    `json:"distance"`
	Row      es.Payload `json:"row"`
}

// ensureEmbeddingsTable creates the table on first open. dims is stored next
// to each vector because comparing vectors of different lengths is an error
// that fails the whole query, so searches only look at matching lengths.
func ensureEmbeddingsTable(ctx context.Context, pool *sql.DB) error {
	_, err := pool.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS `+embeddingsTable+` (
  collection_id TEXT NOT NULL,
  row_key       TEXT NOT NULL,
  dims          INTEGER NOT NULL,
  embedding     BLOB NOT NULL,
  PRIMARY KEY (collection_id, row_key)
)`)
	if err != nil {
		return fmt.Errorf("store: create %s: %w", embeddingsTable, err)
	}
	return nil
}

// vectorText turns []float32 into the '[0.1,0.2]' text vector32() reads.
// json.Marshal refuses NaN and ±Inf, which keeps junk out of the table.
func vectorText(vector []float32) (string, error) {
	if len(vector) == 0 {
		return "", errors.New("store: empty vector")
	}
	text, err := json.Marshal(vector)
	if err != nil {
		return "", fmt.Errorf("store: encode vector: %w", err)
	}
	return string(text), nil // []byte → string copies; the bytes aren't shared
}

// PutEmbedding stores (or replaces) the vector for one row. The row itself is
// not checked: an embedding can arrive before or after its row, and Similar
// only returns embeddings whose row exists.
func (s *Service) PutEmbedding(collection string, key string, vector []float32) error {
	db, _, err := s.table(collection) // validates the collection name
	if err != nil {
		return err
	}
	text, err := vectorText(vector)
	if err != nil {
		return err
	}
	_, err = db.pool.ExecContext(context.Background(), `INSERT INTO `+embeddingsTable+`
  (collection_id, row_key, dims, embedding) VALUES (?, ?, ?, vector32(?))
  ON CONFLICT (collection_id, row_key) DO UPDATE
  SET dims = excluded.dims, embedding = excluded.embedding`,
		collection, key, len(vector), text)
	return err
}

// Similar returns the rows closest to vector, nearest first, in one query:
// the JOIN fetches each row's payload and drops embeddings of deleted rows.
// It scans every embedding of the collection (no vector index), which is
// fine for the few thousand rows a desktop holds.
func (s *Service) Similar(collection string, vector []float32, limit int) ([]Match, error) {
	db, table, err := s.table(collection)
	if err != nil {
		return nil, err
	}
	text, err := vectorText(vector)
	if err != nil {
		return nil, err
	}
	limit = min(max(limit, 1), maxSimilar) // min/max are builtins since Go 1.21
	rows, err := db.pool.QueryContext(context.Background(), `SELECT e.row_key, r.payload,
  vector_distance_cos(e.embedding, vector32(?)) AS distance
FROM `+embeddingsTable+` e JOIN `+quoteIdent(table.Name)+` r ON r.row_key = e.row_key
WHERE e.collection_id = ? AND e.dims = ?
ORDER BY distance LIMIT ?`, text, collection, len(vector), limit)
	if err != nil {
		return nil, fmt.Errorf("store: similar %s: %w", collection, err)
	}
	defer rows.Close()
	matches := []Match{} // non-nil, so the frontend gets [] rather than null
	for rows.Next() {
		var match Match
		var payload string
		// Scan writes into the variables through their addresses (&).
		if err := rows.Scan(&match.Key, &payload, &match.Distance); err != nil {
			return nil, err
		}
		if match.Row, err = es.ParsePayload(payload); err != nil {
			return nil, err
		}
		matches = append(matches, match)
	}
	return matches, rows.Err() // see sync_test.go for why rows.Err matters
}

// pruneEmbeddings deletes embeddings whose row is gone. Similar already hides
// them; this only reclaims space. Called from maintain.
func pruneEmbeddings(ctx context.Context, db *opened) error {
	for id, table := range db.tables { // map order is random in Go; fine here
		_, err := db.pool.ExecContext(ctx, `DELETE FROM `+embeddingsTable+`
WHERE collection_id = ? AND NOT EXISTS
  (SELECT 1 FROM `+quoteIdent(table.Name)+` r WHERE r.row_key = `+embeddingsTable+`.row_key)`, id)
		if err != nil {
			return fmt.Errorf("store: prune embeddings of %s: %w", id, err)
		}
	}
	return nil
}

// quoteIdent wraps a table name in double quotes so SQL reads it as a name,
// never as code. Collection ids come from the frontend, so this matters.
func quoteIdent(name string) string {
	return `"` + strings.ReplaceAll(name, `"`, `""`) + `"`
}
