package tables

import (
	"fmt"
	"strings"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// Table is one collection's typed SQL table. It implements es.RowStore (and
// es.KeyLister) without saying so: Go interfaces are satisfied implicitly by
// having the right methods. rows.go holds those methods; query.go the reads.
type Table struct {
	collection string
	name       string // SQL table name, e.g. resume_experience
	localOnly  bool
	key        Column            // the primary key column
	columns    []Column          // every stored column, key included, in manifest order
	byField    map[string]Column // payload field → column
	derived    map[string]bool   // payload fields dropped on write

	// Statements that never change, built once in newTable.
	selectList string // quoted column list for SELECT
	getSQL     string
	upsertSQL  string
	updateSQL  string
	deleteSQL  string
}

// Compile-time interface checks. Assigning a nil *Table to a variable of the
// interface type fails the build if a method is missing; `_` discards it.
var (
	_ es.RowStore  = (*Table)(nil)
	_ es.KeyLister = (*Table)(nil)
)

func newTable(collection string, localOnly bool, s spec) (*Table, error) {
	t := &Table{
		collection: collection,
		name:       s.Table,
		localOnly:  localOnly,
		columns:    s.Columns,
		byField:    make(map[string]Column, len(s.Columns)),
		derived:    make(map[string]bool, len(s.Derived)),
	}
	nonKey := make([]Column, 0, len(s.Columns))
	for _, column := range s.Columns {
		t.byField[column.Field] = column
		if column.Column == s.Key {
			t.key = column
		} else {
			nonKey = append(nonKey, column)
		}
	}
	if t.key.Column == "" {
		return nil, fmt.Errorf("tables: %s has no key column %q", s.Table, s.Key)
	}
	for _, field := range s.Derived {
		t.derived[field] = true
	}

	table, key := quote(t.name), quote(t.key.Column)
	t.selectList = columnList(t.columns, "")
	t.getSQL = "SELECT " + t.selectList + " FROM " + table + " WHERE " + key + " = ? LIMIT 1"
	t.deleteSQL = "DELETE FROM " + table + " WHERE " + key + " = ?"
	t.updateSQL = "UPDATE " + table + " SET " + joinColumns(nonKey, func(c Column) string {
		return quote(c.Column) + " = ?"
	}) + " WHERE " + key + " = ?"
	// Upsert only names manifest columns, so a conflict update never touches
	// columns the row store doesn't own (such as the derived embedding).
	t.upsertSQL = "INSERT INTO " + table + " (" + t.selectList + ") VALUES (" +
		placeholders(len(t.columns)) + ") ON CONFLICT(" + key + ") DO UPDATE SET " +
		joinColumns(nonKey, func(c Column) string {
			return quote(c.Column) + " = excluded." + quote(c.Column)
		})
	return t, nil
}

// CollectionID, KeyColumn and IsLocalOnly are the descriptive half of
// es.RowStore. KeyColumn names the payload field the engine reads keys from.
func (t *Table) CollectionID() string { return t.collection }
func (t *Table) KeyColumn() string    { return t.key.Field }
func (t *Table) IsLocalOnly() bool    { return t.localOnly }

// SQLName is the table's name in SQLite.
func (t *Table) SQLName() string { return t.name }

// KeySQL is the primary key's column name in SQLite.
func (t *Table) KeySQL() string { return t.key.Column }

// SelectList returns the quoted columns, prefixed with alias ("r") when set,
// for callers that join this table and decode rows with Decode.
func (t *Table) SelectList(alias string) string { return columnList(t.columns, alias) }

// Decode turns one scanned row (values in SelectList order) into a payload.
func (t *Table) Decode(raw []any) es.Payload {
	payload := make(es.Payload, len(t.columns))
	for index, column := range t.columns {
		payload[column.Field] = es.ScanValue(raw[index], column.declared())
	}
	return payload
}

// NumColumns is how many values Decode expects.
func (t *Table) NumColumns() int { return len(t.columns) }

func quote(name string) string { return `"` + strings.ReplaceAll(name, `"`, `""`) + `"` }

func columnList(columns []Column, alias string) string {
	prefix := ""
	if alias != "" {
		prefix = alias + "."
	}
	return joinColumns(columns, func(c Column) string { return prefix + quote(c.Column) })
}

// joinColumns renders each column with render and joins them with commas.
// render is a function value: Go functions can be passed like any variable.
func joinColumns(columns []Column, render func(Column) string) string {
	parts := make([]string, len(columns))
	for index, column := range columns {
		parts[index] = render(column)
	}
	return strings.Join(parts, ", ")
}

func placeholders(count int) string {
	return strings.TrimSuffix(strings.Repeat("?, ", count), ", ")
}
