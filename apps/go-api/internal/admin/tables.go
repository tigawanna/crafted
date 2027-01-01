package admin

import (
	"context"
	"fmt"
	"slices"
	"strings"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
)

// Table is one database table as the admin browser lists it.
type Table struct {
	Name     string   `json:"name"`
	RowCount int64    `json:"rowCount"`
	Columns  []Column `json:"columns"`
}

// Column describes one column.
type Column struct {
	Name       string `db:"name" json:"name"`
	Type       string `db:"type" json:"type"`
	NotNull    bool   `db:"not_null" json:"notNull"`
	PrimaryKey bool   `db:"primary_key" json:"primaryKey"`

	// Table and KeyPosition are only for this package: "-" keeps them out of
	// the JSON. KeyPosition is the column's place in the primary key.
	Table       string `db:"table_name" json:"-"`
	KeyPosition int    `db:"key_position" json:"-"`
}

// columnsSQL reads Postgres's own catalog. This page works on any table, so the
// generated structs are no use here. Tables that start with _ belong to tools.
const columnsSQL = `
SELECT c.relname AS table_name, a.attname AS name, format_type(a.atttypid, a.atttypmod) AS type,
	a.attnotnull AS not_null, k.position IS NOT NULL AS primary_key, COALESCE(k.position, 0) AS key_position
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
LEFT JOIN pg_index i ON i.indrelid = c.oid AND i.indisprimary
LEFT JOIN LATERAL (
	SELECT position FROM unnest(i.indkey::int2[]) WITH ORDINALITY AS key (attnum, position)
	WHERE key.attnum = a.attnum
) k ON true
WHERE c.relkind = 'r' AND c.relname NOT LIKE '\_%' AND ({:table} = '' OR c.relname = {:table})
ORDER BY c.relname, a.attnum`

// quote makes a name safe to put in SQL. It is only used on names that came
// from the catalog, never on what a caller typed.
func quote(name string) string { return `"` + strings.ReplaceAll(name, `"`, `""`) + `"` }

// Tables lists every table with its columns and size.
func (s Store) Tables(ctx context.Context) ([]Table, error) {
	db := s.DB.WithContext(ctx)
	var columns []Column
	if err := db.NewQuery(columnsSQL).Bind(dbx.Params{"table": ""}).All(&columns); err != nil {
		return nil, fmt.Errorf("list tables: %w", err)
	}
	tables := []Table{}
	counts := []string{}
	for _, column := range columns {
		// The rows are sorted by table, so a new name starts a new table.
		if len(tables) == 0 || tables[len(tables)-1].Name != column.Table {
			tables = append(tables, Table{Name: column.Table})
			counts = append(counts, "(SELECT COUNT(*) FROM "+quote(column.Table)+")")
		}
		last := &tables[len(tables)-1]
		column.Type = strings.ToUpper(column.Type)
		last.Columns = append(last.Columns, column)
	}
	if len(tables) == 0 {
		return tables, nil
	}
	// One row with one count per table. Row needs a pointer for each.
	into := make([]any, len(tables))
	for i := range tables {
		into[i] = &tables[i].RowCount
	}
	if err := db.NewQuery("SELECT " + strings.Join(counts, ", ")).Row(into...); err != nil {
		return nil, fmt.Errorf("count rows: %w", err)
	}
	return tables, nil
}

// table is what the queries on one table need to know about it.
type table struct {
	name    string
	columns []Column
	key     []Column // the primary key, in its own order
	mode    string
}

// Modes say what an admin may do with a table's rows.
const (
	modeDirect   = "direct"
	modeReadOnly = "readonly"
)

// readOnly are the tables sync depends on. Changing the ones made from the event
// log would not last either: the next edit from a device writes over it.
var readOnly = append([]string{
	models.SyncEvent{}.TableName(), models.SyncBackend{}.TableName(), models.SyncSquashState{}.TableName(),
}, models.SyncedTables...)

// find looks a table up by name. Every query below uses the name it returns,
// so a caller can only ever name a table that exists.
func find(db dbx.Builder, name string) (table, error) {
	var columns []Column
	if err := db.NewQuery(columnsSQL).Bind(dbx.Params{"table": name}).All(&columns); err != nil {
		return table{}, fmt.Errorf("describe table: %w", err)
	}
	if len(columns) == 0 {
		return table{}, problem.NotFound(fmt.Sprintf("Unknown table %q", name))
	}
	found := table{name: columns[0].Table, columns: columns, mode: modeDirect}
	if slices.Contains(readOnly, found.name) {
		found.mode = modeReadOnly
	}
	for _, column := range columns {
		if column.PrimaryKey {
			found.key = append(found.key, column)
		}
	}
	slices.SortFunc(found.key, func(a, b Column) int { return a.KeyPosition - b.KeyPosition })
	return found, nil
}

// display is the columns as the API shows them, types in capitals.
func (t table) display() []Column {
	shown := slices.Clone(t.columns) // a copy: the types are still needed as they are
	for i := range shown {
		shown[i].Type = strings.ToUpper(shown[i].Type)
	}
	return shown
}
