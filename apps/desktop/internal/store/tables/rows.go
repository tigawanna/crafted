package tables

import (
	"context"
	"fmt"
	"strings"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// The engine calls these inside its write transaction (tx). They must not
// commit, start goroutines, or hold anything past the call.

// Get returns one row as a payload, or nil when the key is absent.
func (t *Table) Get(ctx context.Context, tx es.Executor, key es.Key) (es.Payload, error) {
	raw := make([]any, len(t.columns))
	pointers := make([]any, len(t.columns))
	for index := range raw {
		pointers[index] = &raw[index] // Scan writes through pointers
	}
	rows, err := tx.QueryContext(ctx, t.getSQL, es.KeyString(key))
	if err != nil {
		return nil, fmt.Errorf("tables: read %s: %w", t.name, err)
	}
	defer rows.Close()
	if !rows.Next() {
		return nil, rows.Err()
	}
	if err := rows.Scan(pointers...); err != nil {
		return nil, fmt.Errorf("tables: scan %s: %w", t.name, err)
	}
	return t.Decode(raw), rows.Err()
}

// Put writes a row. Insert writes only the fields given and leaves SQL
// defaults to fill the rest; upsert and update write every column, so a field
// missing from the payload becomes NULL.
func (t *Table) Put(ctx context.Context, tx es.Executor, row es.Payload, mode es.PutMode) error {
	given := make([]Column, 0, len(row))
	for field, value := range row {
		if t.derived[field] {
			continue
		}
		column, ok := t.byField[field]
		if !ok {
			return fmt.Errorf("%w: %s.%s", es.ErrUnknownColumn, t.collection, field)
		}
		if isStructured(value) && column.Kind != KindJSON {
			return fmt.Errorf("%w: %s.%s", es.ErrStructuredValue, t.collection, field)
		}
		given = append(given, column)
	}

	var statement string
	var args []any
	switch mode {
	case es.PutInsert:
		if len(given) == 0 {
			return fmt.Errorf("tables: insert into %s has no columns", t.name)
		}
		statement = "INSERT INTO " + quote(t.name) + " (" + columnList(given, "") +
			") VALUES (" + placeholders(len(given)) + ")"
		args = t.values(row, given)
	case es.PutUpsert:
		statement = t.upsertSQL
		args = t.values(row, t.columns)
	case es.PutUpdate:
		statement = t.updateSQL
		for _, column := range t.columns {
			if column != t.key {
				args = append(args, es.SQLValue(row[column.Field], column.declared()))
			}
		}
		args = append(args, es.KeyString(row[t.key.Field]))
	default:
		return fmt.Errorf("tables: unknown PutMode %d", mode)
	}

	result, err := tx.ExecContext(ctx, statement, args...)
	if err != nil {
		if mode == es.PutInsert && isDuplicate(err) {
			return fmt.Errorf("%w: %s", es.ErrDuplicateKey, t.collection)
		}
		return fmt.Errorf("tables: write %s: %w", t.name, err)
	}
	if mode == es.PutUpdate {
		affected, err := result.RowsAffected()
		if err != nil {
			return fmt.Errorf("tables: check %s update: %w", t.name, err)
		}
		if affected == 0 {
			return fmt.Errorf("%w: %s/%v", es.ErrNotFound, t.collection, row[t.key.Field])
		}
	}
	return nil
}

// Delete removes one row and reports whether it existed.
func (t *Table) Delete(ctx context.Context, tx es.Executor, key es.Key) (bool, error) {
	result, err := tx.ExecContext(ctx, t.deleteSQL, es.KeyString(key))
	if err != nil {
		return false, fmt.Errorf("tables: delete %s: %w", t.name, err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return false, fmt.Errorf("tables: check %s delete: %w", t.name, err)
	}
	return affected > 0, nil
}

// Keys implements es.KeyLister: the engine lists keys this way when it
// rebuilds the replica, since the SQL table isn't named after the collection.
func (t *Table) Keys(ctx context.Context, tx es.Executor) ([]es.Key, error) {
	rows, err := tx.QueryContext(ctx, "SELECT "+quote(t.key.Column)+" FROM "+quote(t.name))
	if err != nil {
		return nil, fmt.Errorf("tables: list keys of %s: %w", t.name, err)
	}
	defer rows.Close()
	var keys []es.Key
	for rows.Next() {
		var key string
		if err := rows.Scan(&key); err != nil {
			return nil, err
		}
		keys = append(keys, key)
	}
	return keys, rows.Err()
}

func (t *Table) values(row es.Payload, columns []Column) []any {
	args := make([]any, len(columns))
	for index, column := range columns {
		args[index] = es.SQLValue(row[column.Field], column.declared())
	}
	return args
}

// isStructured reports an object or array. A type switch branches on the
// dynamic type stored in an interface value.
func isStructured(value any) bool {
	switch value.(type) {
	case map[string]any, es.Payload, []any:
		return true
	}
	return false
}

// isDuplicate matches SQLite's and Turso's unique / primary key messages, not
// other constraints (NOT NULL), which are real errors in the payload.
func isDuplicate(err error) bool {
	message := strings.ToLower(err.Error())
	return strings.Contains(message, "unique") || strings.Contains(message, "primary key")
}
