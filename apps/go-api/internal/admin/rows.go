package admin

import (
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/database"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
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
