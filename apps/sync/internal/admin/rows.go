package admin

import (
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/sync/internal/database"
	"github.com/tigawanna/crafted/apps/sync/internal/models"
	"github.com/tigawanna/crafted/apps/sync/internal/problem"
)

// Row is one row in the browser. RowKey names it in later requests; it is
// empty when the table has no primary key.
type Row struct {
	RowKey string         `json:"rowKey"`
	Cells  map[string]any `json:"cells"`
}

// RowPage is one page of a table. Page counts from 0.
type RowPage struct {
	Table    string   `json:"table"`
	Total    int64    `json:"total"`
	Page     int      `json:"page"`
	PageSize int      `json:"pageSize"`
	Columns  []Column `json:"columns"`
	Rows     []Row    `json:"rows"`
}

// Field is one cell of an opened row.
type Field struct {
	Name       string `json:"name"`
	Type       string `json:"type"`
	PrimaryKey bool   `json:"primaryKey"`
	NotNull    bool   `json:"notNull"`
	Value      any    `json:"value"`
	Kind       string `json:"kind"`
	Editable   bool   `json:"editable"`
}

// RowDetail is one opened row.
type RowDetail struct {
	Table  string  `json:"table"`
	RowKey string  `json:"rowKey"`
	Mode   string  `json:"mode"`
	Fields []Field `json:"fields"`
}

// storedRow is a row as Postgres hands it over: as JSON, because the columns
// are not known when this code is compiled.
type storedRow struct {
	Data models.JSONText `db:"data"`
	Key  models.JSONText `db:"key"`
}

func (r storedRow) values() (map[string]any, error) {
	decoder := json.NewDecoder(strings.NewReader(string(r.Data)))
	decoder.UseNumber() // keeps long numbers exact, where float64 would round them
	var values map[string]any
	return values, decoder.Decode(&values)
}

// selectSQL starts a query for whole rows and their keys.
func (t table) selectSQL() string {
	key := make([]string, len(t.key))
	for i, column := range t.key {
		key[i] = "CAST(" + quote(column.Name) + " AS text)"
	}
	return "SELECT to_jsonb(t) AS data, jsonb_build_array(" + strings.Join(key, ", ") + ") AS key FROM " + quote(t.name) + " t "
}

// Rows reads one page of a table, optionally only rows that hold the search
// text. Columns with secrets are not searched: whether a guess matches would
// give them away bit by bit.
func (s Store) Rows(ctx context.Context, name, search string, page, pageSize int) (RowPage, error) {
	db := s.DB.WithContext(ctx)
	t, err := find(db, name)
	if err != nil {
		return RowPage{}, err
	}
	where, order := "", []string{}
	if search = strings.TrimSpace(search); search != "" {
		var matches []string
		for _, column := range t.columns {
			if !isSecret(t.name, column.Name) {
				matches = append(matches, "strpos(lower(CAST("+quote(column.Name)+" AS text)), lower({:search})) > 0")
			}
		}
		where = "WHERE " + strings.Join(matches, " OR ")
	}
	params := dbx.Params{"search": search, "limit": pageSize, "offset": page * pageSize}
	for _, column := range t.key {
		order = append(order, quote(column.Name)+" DESC")
	}
	if len(order) == 0 {
		order = append(order, quote(t.columns[0].Name)+" DESC")
	}

	result := RowPage{Table: t.name, Page: page, PageSize: pageSize, Columns: t.display(), Rows: []Row{}}
	if err := db.NewQuery("SELECT COUNT(*) FROM " + quote(t.name) + " t " + where).Bind(params).Row(&result.Total); err != nil {
		return RowPage{}, fmt.Errorf("count rows: %w", err)
	}
	statement := t.selectSQL() + where + " ORDER BY " + strings.Join(order, ", ") + " LIMIT {:limit} OFFSET {:offset}"
	var stored []storedRow
	if err := db.NewQuery(statement).Bind(params).All(&stored); err != nil {
		return RowPage{}, fmt.Errorf("read rows: %w", err)
	}
	for _, row := range stored {
		values, err := row.values()
		if err != nil {
			return RowPage{}, fmt.Errorf("decode row: %w", err)
		}
		cells := make(map[string]any, len(t.columns))
		for _, column := range t.columns {
			cells[column.Name] = cell(t.name, column, values[column.Name])
		}
		result.Rows = append(result.Rows, Row{RowKey: encodeKey(t, row.Key), Cells: cells})
	}
	return result, nil
}

func encodeKey(t table, key []byte) string {
	if len(t.key) == 0 {
		return ""
	}
	return base64.RawURLEncoding.EncodeToString(key)
}

// match turns a row key back into a WHERE condition on the primary key.
func (t table) match(rowKey string) (string, dbx.Params, error) {
	gone := problem.NotFound("Row no longer exists in " + t.name)
	raw, err := base64.RawURLEncoding.DecodeString(rowKey)
	if err != nil {
		return "", nil, gone
	}
	var values []string
	if err := json.Unmarshal(raw, &values); err != nil || len(values) != len(t.key) || len(values) == 0 {
		return "", nil, gone
	}
	conditions, params := make([]string, len(values)), dbx.Params{}
	for i, column := range t.key {
		name := fmt.Sprintf("key%d", i)
		conditions[i] = fmt.Sprintf("%s = CAST({:%s} AS %s)", quote(column.Name), name, column.Type)
		params[name] = values[i]
	}
	return " WHERE " + strings.Join(conditions, " AND "), params, nil
}

// Row opens one row.
func (s Store) Row(ctx context.Context, name, rowKey string) (RowDetail, error) {
	db := s.DB.WithContext(ctx)
	t, err := find(db, name)
	if err != nil {
		return RowDetail{}, err
	}
	where, params, err := t.match(rowKey)
	if err != nil {
		return RowDetail{}, err
	}
	var stored storedRow
	err = db.NewQuery(t.selectSQL() + where).Bind(params).One(&stored)
	if errors.Is(err, sql.ErrNoRows) || database.IsBadData(err) {
		return RowDetail{}, problem.NotFound("Row no longer exists in " + t.name)
	}
	if err != nil {
		return RowDetail{}, fmt.Errorf("read row: %w", err)
	}
	values, err := stored.values()
	if err != nil {
		return RowDetail{}, fmt.Errorf("decode row: %w", err)
	}
	detail := RowDetail{Table: t.name, RowKey: rowKey, Mode: t.mode}
	for i, column := range t.display() {
		value, kind := field(t.name, t.columns[i], values[column.Name])
		detail.Fields = append(detail.Fields, Field{
			Name: column.Name, Type: column.Type, PrimaryKey: column.PrimaryKey, NotNull: column.NotNull,
			Value: value, Kind: kind, Editable: t.editable(t.columns[i]),
		})
	}
	return detail, nil
}

func (t table) editable(column Column) bool {
	return t.mode == modeDirect && !column.PrimaryKey && column.Name != "updated_at" &&
		column.Type != "bytea" && !isSecret(t.name, column.Name)
}

// RowChange is the answer to an update.
type RowChange struct {
	Mode    string `json:"mode"`
	Changed int    `json:"changed"`
}

// UpdateRow sets cells of one row. Values arrive as text and Postgres turns
// them into the column's type; null empties the cell.
func (s Store) UpdateRow(ctx context.Context, name, rowKey string, values map[string]*string) (RowChange, error) {
	err := s.change(ctx, name, rowKey, func(t table) (string, dbx.Params, error) {
		assignments, params := []string{}, dbx.Params{}
		for column, value := range values {
			at := slices.IndexFunc(t.columns, func(c Column) bool { return c.Name == column })
			if at < 0 || !t.editable(t.columns[at]) {
				return "", nil, problem.BadRequest(fmt.Sprintf("Column %q cannot be edited", column))
			}
			if value == nil && t.columns[at].NotNull {
				return "", nil, problem.BadRequest(fmt.Sprintf("Column %q cannot be empty", column))
			}
			parameter := fmt.Sprintf("value%d", at)
			assignments = append(assignments, fmt.Sprintf("%s = CAST({:%s} AS %s)", quote(column), parameter, t.columns[at].Type))
			params[parameter] = value
		}
		if len(assignments) == 0 {
			return "", nil, problem.BadRequest("values is empty")
		}
		if slices.ContainsFunc(t.columns, func(c Column) bool { return c.Name == "updated_at" }) {
			assignments = append(assignments, "updated_at = now()")
		}
		return "UPDATE " + quote(t.name) + " SET " + strings.Join(assignments, ", "), params, nil
	})
	return RowChange{Mode: modeDirect, Changed: len(values)}, err
}

// RowDeletion is the answer to a delete. DeletedReferences stays 0: it counted
// synced rows, which can no longer be deleted here.
type RowDeletion struct {
	Mode              string `json:"mode"`
	DeletedReferences int    `json:"deletedReferences"`
}

// DeleteRow removes one row, and whatever the database is set up to remove with
// it: deleting a user deletes everything they own.
func (s Store) DeleteRow(ctx context.Context, name, rowKey string) (RowDeletion, error) {
	err := s.change(ctx, name, rowKey, func(t table) (string, dbx.Params, error) {
		return "DELETE FROM " + quote(t.name), dbx.Params{}, nil
	})
	return RowDeletion{Mode: modeDirect}, err
}

// change runs one statement on one row. build gets the table and returns the
// statement up to its WHERE.
func (s Store) change(ctx context.Context, name, rowKey string, build func(table) (string, dbx.Params, error)) error {
	err := s.DB.WithContext(ctx).TransactionalContext(ctx, nil, func(tx *dbx.Tx) error {
		// The lock compaction takes too, and pushes share: nobody writes events
		// while a row they may belong to changes. See events.lockUser.
		if _, err := tx.NewQuery(`SELECT pg_advisory_xact_lock(hashtext('ajr:event-log'))`).Execute(); err != nil {
			return err
		}
		t, err := find(tx, name)
		if err != nil {
			return err
		}
		if t.mode == modeReadOnly {
			return problem.BadRequest(t.name + " is read-only")
		}
		statement, params, err := build(t)
		if err != nil {
			return err
		}
		where, keys, err := t.match(rowKey)
		if err != nil {
			return err
		}
		for name, value := range keys {
			params[name] = value
		}
		result, err := tx.NewQuery(statement + where).Bind(params).Execute()
		if err != nil {
			return err
		}
		if count, err := result.RowsAffected(); err != nil || count == 0 {
			return errors.Join(err, problem.NotFound("Row no longer exists in "+t.name))
		}
		return nil
	})
	// Postgres's own words are the useful answer here, and the reader is an admin.
	if database.IsRejected(err) {
		return problem.BadRequest("The database refused this change: " + err.Error())
	}
	return err
}
