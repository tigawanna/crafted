package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// Embeddings use liustack's ext/vec functions, which openPool adds to every
// connection: vec_f32('[...]') packs a JSON array into a little-endian
// float32 BLOB (4 bytes per number), and vec_distance_cosine compares two of
// them. These are the bytes Turso's vector32 wrote too, so a local.db from
// the Turso days keeps its vectors.
//
// Embeddings are derived data, so they live in their own local table and never
// enter the event log or sync. Each device rebuilds them from the rows it has.
// tables/local.sql creates the table and explains its columns.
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

// vectorText turns []float32 into the '[0.1,0.2]' text vec_f32() reads.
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
  (collection_id, row_key, dims, embedding) VALUES (?, ?, ?, vec_f32(?))
  ON CONFLICT (collection_id, row_key) DO UPDATE
  SET dims = excluded.dims, embedding = excluded.embedding`,
		collection, key, len(vector), text)
	return err
}

// Similar returns the rows closest to vector, nearest first, in one query:
// the JOIN fetches each row's columns and drops embeddings of deleted rows.
// It scans every embedding of the collection (no vector index), which is
// fine for the few thousand rows a desktop holds.
func (s *Service) Similar(collection string, vector []float32, limit int) ([]Match, error) {
	db, err := s.current()
	if err != nil {
		return nil, err
	}
	table, ok := db.typed[collection]
	if !ok {
		return nil, fmt.Errorf("store: collection %q has no typed table to search", collection)
	}
	text, err := vectorText(vector)
	if err != nil {
		return nil, err
	}
	limit = min(max(limit, 1), maxSimilar) // min/max are builtins since Go 1.21
	rows, err := db.pool.QueryContext(context.Background(), `SELECT e.row_key, `+table.SelectList("r")+`,
  vec_distance_cosine(e.embedding, vec_f32(?)) AS distance
FROM `+embeddingsTable+` e JOIN `+quoteIdent(table.SQLName())+` r ON r.`+quoteIdent(table.KeySQL())+` = e.row_key
WHERE e.collection_id = ? AND e.dims = ?
ORDER BY distance LIMIT ?`, text, collection, len(vector), limit)
	if err != nil {
		return nil, fmt.Errorf("store: similar %s: %w", collection, err)
	}
	defer rows.Close()
	// Scan writes into variables through their addresses (&). The row's
	// columns land in raw, between the key and the distance.
	raw := make([]any, table.NumColumns())
	targets := make([]any, 0, len(raw)+2)
	var match Match
	targets = append(targets, &match.Key)
	for index := range raw {
		targets = append(targets, &raw[index])
	}
	targets = append(targets, &match.Distance)
	matches := []Match{} // non-nil, so the frontend gets [] rather than null
	for rows.Next() {
		if err := rows.Scan(targets...); err != nil {
			return nil, err
		}
		match.Row = table.Decode(raw)
		matches = append(matches, match) // appends a copy of the struct
	}
	return matches, rows.Err() // see sync_test.go for why rows.Err matters
}

// pruneEmbeddings deletes embeddings whose row is gone. Similar already hides
// them; this only reclaims space. Called from maintain.
func pruneEmbeddings(ctx context.Context, db *opened) error {
	for id, table := range db.typed { // map order is random in Go; fine here
		_, err := db.pool.ExecContext(ctx, `DELETE FROM `+embeddingsTable+`
WHERE collection_id = ? AND NOT EXISTS
  (SELECT 1 FROM `+quoteIdent(table.SQLName())+` r WHERE r.`+quoteIdent(table.KeySQL())+` = `+embeddingsTable+`.row_key)`, id)
		if err != nil {
			return fmt.Errorf("store: prune embeddings of %s: %w", id, err)
		}
		_, err = db.pool.ExecContext(ctx, `DELETE FROM `+embeddingStateTable+`
WHERE collection_id = ? AND NOT EXISTS
  (SELECT 1 FROM `+quoteIdent(table.SQLName())+` r WHERE r.`+quoteIdent(table.KeySQL())+` = `+embeddingStateTable+`.row_key)`, id)
		if err != nil {
			return fmt.Errorf("store: prune embedding state of %s: %w", id, err)
		}
	}
	return nil
}

// quoteIdent wraps a table name in double quotes so SQL reads it as a name,
// never as code. Collection ids come from the frontend, so this matters.
func quoteIdent(name string) string {
	return `"` + strings.ReplaceAll(name, `"`, `""`) + `"`
}
