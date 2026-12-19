package store

import (
	"context"
	"database/sql"
	"encoding/binary"
	"errors"
	"fmt"
	"math"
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
// tables/local.sql creates the table and explains its columns: one vector
// per chunk of a row, chunk 0 first.
const embeddingsTable = "store_embedding_chunks"

// maxSimilar caps one search so a bad limit can't load a whole collection.
const maxSimilar = 100

// Match is one Similar result. Distance is cosine distance: 0 means the same
// direction, 1 unrelated, 2 opposite.
type Match struct {
	Key      string     `json:"key"`
	Distance float64    `json:"distance"`
	Row      es.Payload `json:"row"`
}

// vectorBlob packs []float32 as the little-endian float32 BLOB that
// vec_f32() produces and the embedding column holds. Writing the bytes
// directly skips a JSON round trip per vector. NaN and ±Inf are refused, so
// junk never reaches the table.
func vectorBlob(vector []float32) ([]byte, error) {
	if len(vector) == 0 {
		return nil, errors.New("store: empty vector")
	}
	blob := make([]byte, 4*len(vector))
	for index, value := range vector {
		if math.IsNaN(float64(value)) || math.IsInf(float64(value), 0) {
			return nil, errors.New("store: vector holds NaN or Inf")
		}
		// PutUint32 writes the float's raw bits into 4 bytes, low byte first.
		binary.LittleEndian.PutUint32(blob[4*index:], math.Float32bits(value))
	}
	return blob, nil
}

// PutEmbedding stores (or replaces) the vector for one row, as its only
// chunk. The row itself is not checked: an embedding can arrive before or
// after its row, and Similar only returns embeddings whose row exists.
func (s *Service) PutEmbedding(collection string, key string, vector []float32) error {
	db, _, err := s.table(collection) // validates the collection name
	if err != nil {
		return err
	}
	ctx := context.Background()
	tx, err := db.pool.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit
	if err := writeChunks(ctx, tx, collection, key, [][]float32{vector}); err != nil {
		return err
	}
	return tx.Commit()
}

// execer is the one method writeChunks needs. *sql.DB and *sql.Tx both
// have it, so either satisfies the interface without saying so (Go
// interfaces are implicit); callers pass a Tx so the delete and the inserts
// land together.
type execer interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

// writeChunks replaces a row's vectors with one per chunk, numbered in
// order. The delete first matters: a row that shrank from three chunks to
// two must not keep its old third.
func writeChunks(ctx context.Context, db execer, collection, key string, vectors [][]float32) error {
	if len(vectors) == 0 {
		return errors.New("store: no vectors for " + key)
	}
	if _, err := db.ExecContext(ctx, `DELETE FROM `+embeddingsTable+` WHERE collection_id = ? AND row_key = ?`,
		collection, key); err != nil {
		return fmt.Errorf("store: clear embedding chunks: %w", err)
	}
	for chunk, vector := range vectors {
		blob, err := vectorBlob(vector)
		if err != nil {
			return err
		}
		if _, err := db.ExecContext(ctx, `INSERT INTO `+embeddingsTable+`
  (collection_id, row_key, chunk, dims, embedding) VALUES (?, ?, ?, ?, ?)`,
			collection, key, chunk, len(vector), blob); err != nil {
			return fmt.Errorf("store: save embedding chunk %d: %w", chunk, err)
		}
	}
	return nil
}

// Similar returns the rows closest to vector, nearest first, in one query:
// the JOIN fetches each row's columns and drops embeddings of deleted rows.
// A row with several chunks is ranked by its closest one: GROUP BY folds the
// chunks into one result and min() keeps the best distance. (SQLite lets the
// row's own columns sit beside min() without being grouped; they are the
// same for every chunk of a row.)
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
	blob, err := vectorBlob(vector)
	if err != nil {
		return nil, err
	}
	limit = min(max(limit, 1), maxSimilar) // min/max are builtins since Go 1.21
	// The query goes in as the column's own blob format, so SQLite parses
	// no JSON per search (about 30 % faster on a 1.5k-row scan; Tangerine
	// does the same).
	rows, err := db.pool.QueryContext(context.Background(), `SELECT e.row_key, `+table.SelectList("r")+`,
  min(vec_distance_cosine(e.embedding, ?)) AS distance
FROM `+embeddingsTable+` e JOIN `+quoteIdent(table.SQLName())+` r ON r.`+quoteIdent(table.KeySQL())+` = e.row_key
WHERE e.collection_id = ? AND e.dims = ?
GROUP BY e.row_key
ORDER BY distance LIMIT ?`, blob, collection, len(vector), limit)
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
