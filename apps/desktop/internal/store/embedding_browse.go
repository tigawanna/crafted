package store

import (
	"context"
	"encoding/binary"
	"fmt"
	"math"
	"strings"
)

// Reads for the Stored vectors tab: page through what the indexer wrote,
// count it per model, and drop one model's vectors. Like the rest of the
// index plumbing these are package-level functions, so Wails does not bind
// them; internal/embeddings wraps them in bound methods.

// maxStoredPage caps one page so a bad limit can't pull every vector.
const maxStoredPage = 200

// StoredEmbeddingFilter narrows a page. Empty strings mean "any".
type StoredEmbeddingFilter struct {
	Collection     string
	Model          string
	Limit          int
	Offset         int
	IncludeVectors bool
}

// StoredEmbedding is one stored vector and what it was made from. Vector is
// nil unless the filter asked for values: 256 floats per row add up.
type StoredEmbedding struct {
	Collection string
	Key        string
	Model      string
	Dims       int
	EmbeddedAt int64 // Unix milliseconds
	Vector     []float32
}

// StoredModelCount is how many vectors one model key has written.
type StoredModelCount struct {
	Model string
	Rows  int
}

// where builds the shared WHERE clause and its arguments. Each condition is
// added only when set, so the empty filter matches every row.
func (f StoredEmbeddingFilter) where() (string, []any) {
	conditions := []string{"1 = 1"}
	args := []any{}
	if f.Collection != "" {
		conditions = append(conditions, "s.collection_id = ?")
		args = append(args, f.Collection)
	}
	if f.Model != "" {
		conditions = append(conditions, "s.model = ?")
		args = append(args, f.Model)
	}
	return strings.Join(conditions, " AND "), args
}

// StoredEmbeddings returns one page, newest first, and the total that
// matches the filter. The state table drives the page (it has the model and
// the time); the JOIN adds dims and, when asked, the vector bytes, in the
// same statement rather than one lookup per row. It joins chunk 0 only, so a
// long row shows once, with its first chunk's vector.
func StoredEmbeddings(ctx context.Context, s *Service, filter StoredEmbeddingFilter) ([]StoredEmbedding, int, error) {
	db, err := s.current()
	if err != nil {
		return nil, 0, err
	}
	where, args := filter.where()
	from := ` FROM ` + embeddingStateTable + ` s JOIN ` + embeddingsTable + ` e
  ON e.collection_id = s.collection_id AND e.row_key = s.row_key AND e.chunk = 0
WHERE ` + where
	var total int
	if err := db.pool.QueryRowContext(ctx, `SELECT count(*)`+from, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("store: count stored embeddings: %w", err)
	}
	vectorColumn := "NULL"
	if filter.IncludeVectors {
		vectorColumn = "e.embedding"
	}
	limit := min(max(filter.Limit, 1), maxStoredPage)
	// append(args, …) may reuse args' backing array; args isn't read again,
	// so sharing it is harmless here.
	rows, err := db.pool.QueryContext(ctx, `SELECT s.collection_id, s.row_key, s.model, e.dims, s.embedded_at, `+
		vectorColumn+from+` ORDER BY s.embedded_at DESC, s.row_key LIMIT ? OFFSET ?`,
		append(args, limit, max(filter.Offset, 0))...)
	if err != nil {
		return nil, 0, fmt.Errorf("store: stored embeddings: %w", err)
	}
	defer rows.Close()
	page := []StoredEmbedding{} // [] rather than null for the frontend
	for rows.Next() {
		var item StoredEmbedding
		var blob []byte // stays nil when the column is NULL
		if err := rows.Scan(&item.Collection, &item.Key, &item.Model, &item.Dims, &item.EmbeddedAt, &blob); err != nil {
			return nil, 0, err
		}
		item.Vector = decodeVector(blob)
		page = append(page, item)
	}
	return page, total, rows.Err()
}

// decodeVector reads the little-endian float32 bytes vec_f32 wrote: four
// bytes per number. nil in, nil out.
func decodeVector(blob []byte) []float32 {
	if len(blob) == 0 {
		return nil
	}
	vector := make([]float32, len(blob)/4)
	for index := range vector {
		bits := binary.LittleEndian.Uint32(blob[index*4:])
		vector[index] = math.Float32frombits(bits)
	}
	return vector
}

// StoredModelCounts returns how many vectors each model key has, largest
// first. More than one appears after switching to another model family.
func StoredModelCounts(ctx context.Context, s *Service) ([]StoredModelCount, error) {
	db, err := s.current()
	if err != nil {
		return nil, err
	}
	rows, err := db.pool.QueryContext(ctx, `SELECT model, count(*) AS n FROM `+embeddingStateTable+`
GROUP BY model ORDER BY n DESC, model`)
	if err != nil {
		return nil, fmt.Errorf("store: stored model counts: %w", err)
	}
	defer rows.Close()
	counts := []StoredModelCount{}
	for rows.Next() {
		var count StoredModelCount
		if err := rows.Scan(&count.Model, &count.Rows); err != nil {
			return nil, err
		}
		counts = append(counts, count)
	}
	return counts, rows.Err()
}

// ForgetModelEmbeddings deletes the vectors one model key wrote, and their
// state, in one transaction. The vectors go first because the state rows
// are how we know which vectors belong to the model.
func ForgetModelEmbeddings(ctx context.Context, s *Service, model string) error {
	db, err := s.current()
	if err != nil {
		return err
	}
	tx, err := db.pool.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit
	if _, err := tx.ExecContext(ctx, `DELETE FROM `+embeddingsTable+` WHERE EXISTS (
  SELECT 1 FROM `+embeddingStateTable+` s
  WHERE s.model = ? AND s.collection_id = `+embeddingsTable+`.collection_id AND s.row_key = `+embeddingsTable+`.row_key)`,
		model); err != nil {
		return fmt.Errorf("store: forget model embeddings: %w", err)
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM `+embeddingStateTable+` WHERE model = ?`, model); err != nil {
		return fmt.Errorf("store: forget model embedding state: %w", err)
	}
	return tx.Commit()
}
