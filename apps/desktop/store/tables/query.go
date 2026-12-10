package tables

import (
	"context"
	"fmt"
	"strconv"
	"strings"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// Reads for the frontend's generic Query / Count bindings. compile.go turns
// es.Query into SQL over this table's columns.

// where compiles the filter, or returns "" for no filter.
func (c *compiler) where(filter *es.Filter) (string, error) {
	if filter == nil {
		return "", nil
	}
	clause, err := c.filter(*filter)
	return " WHERE " + clause, err
}

// orderAndPage compiles ORDER BY (with the key as a stable tie-break) and
// LIMIT/OFFSET.
func (c *compiler) orderAndPage(query es.Query) (string, error) {
	terms := make([]string, 0, len(query.OrderBy)+1)
	for _, term := range query.OrderBy {
		column, err := c.field(term.Field)
		if err != nil {
			return "", err
		}
		switch term.Nulls {
		case "first":
			terms = append(terms, "("+column+" IS NULL) DESC")
		case "last":
			terms = append(terms, "("+column+" IS NULL) ASC")
		case "":
		default:
			return "", fmt.Errorf("%w: nulls must be first or last", es.ErrBadQuery)
		}
		// A JSON path binds an argument per use, so resolve it again.
		if term.Nulls != "" {
			if column, err = c.field(term.Field); err != nil {
				return "", err
			}
		}
		direction := " ASC"
		if term.Desc {
			direction = " DESC"
		}
		terms = append(terms, column+direction)
	}
	terms = append(terms, quote(c.table.key.Column)+" ASC")
	sql := " ORDER BY " + strings.Join(terms, ", ")
	if query.Limit < 0 || query.Offset < 0 {
		return "", fmt.Errorf("%w: negative limit or offset", es.ErrBadQuery)
	}
	if query.Limit > 0 || query.Offset > 0 {
		limit := query.Limit
		if limit == 0 {
			limit = -1 // SQLite: no limit
		}
		sql += " LIMIT " + strconv.Itoa(limit) + " OFFSET " + strconv.Itoa(query.Offset)
	}
	return sql, nil
}

// Query returns the rows matching query.
func (t *Table) Query(ctx context.Context, db es.Executor, query es.Query) ([]es.Payload, error) {
	c := &compiler{table: t}
	where, err := c.where(query.Where)
	if err != nil {
		return nil, err
	}
	order, err := c.orderAndPage(query)
	if err != nil {
		return nil, err
	}
	rows, err := db.QueryContext(ctx, "SELECT "+t.selectList+" FROM "+quote(t.name)+where+order, c.args...)
	if err != nil {
		return nil, fmt.Errorf("tables: query %s: %w", t.name, err)
	}
	defer rows.Close()
	out := make([]es.Payload, 0)
	raw := make([]any, len(t.columns))
	pointers := make([]any, len(t.columns))
	for index := range raw {
		pointers[index] = &raw[index]
	}
	for rows.Next() {
		if err := rows.Scan(pointers...); err != nil {
			return nil, fmt.Errorf("tables: scan %s: %w", t.name, err)
		}
		out = append(out, t.Decode(raw))
	}
	return out, rows.Err()
}

// Count returns how many rows match where (nil counts every row).
func (t *Table) Count(ctx context.Context, db es.Executor, where *es.Filter) (int, error) {
	c := &compiler{table: t}
	clause, err := c.where(where)
	if err != nil {
		return 0, err
	}
	var total int
	err = db.QueryRowContext(ctx, "SELECT COUNT(*) FROM "+quote(t.name)+clause, c.args...).Scan(&total)
	if err != nil {
		return 0, fmt.Errorf("tables: count %s: %w", t.name, err)
	}
	return total, nil
}
