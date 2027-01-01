package admin

import (
	"context"
	"fmt"
	"regexp"
	"slices"
	"strings"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
)

// Cutoff narrows a truncate to rows older than a moment, in Unix milliseconds.
//
// Before is a pointer so that a missing value is nil. A plain int64 would read
// as 0, and a request that forgot the date must be refused, not guessed at.
type Cutoff struct {
	Column string `json:"column"`
	Before *int64 `json:"before"`
}

// Reference counts the rows of another table that point at the rows to delete.
type Reference struct {
	Table  string `json:"table"`
	Column string `json:"column"`
	Rows   int64  `json:"rows"`
}

// TruncatePreview says what a truncate would do.
type TruncatePreview struct {
	Table         string      `json:"table"`
	Mode          string      `json:"mode"`
	CutoffColumns []string    `json:"cutoffColumns"`
	Rows          int64       `json:"rows"`
	BlockedBy     []Reference `json:"blockedBy"` // these stop it
	Cascades      []Reference `json:"cascades"`  // these are deleted too

	// where picks the rows. It has a lower-case name, so it stays in this
	// package and out of the JSON.
	where  string
	params dbx.Params
}

// Truncation is the answer to a truncate. Deleted leaves out cascaded rows.
type Truncation struct {
	Mode    string `json:"mode"`
	Deleted int64  `json:"deleted"`
}

// keep are tables an admin has to empty on purpose: rows in them stop their
// parent from being emptied, where the database would delete them silently.
var keep = append([]string{"resume_ai_chat", "resume_ai_conversation", "resume_ai_message"}, readOnly...)

var dateName = regexp.MustCompile(`(?i)(_at|_date|date|time|timestamp)$`)

func (c Column) holdsDate() bool {
	return dateName.MatchString(c.Name) || strings.Contains(c.Type, "date") || strings.Contains(c.Type, "time")
}

// older is the WHERE condition for a cutoff.
func (t table) older(cutoff *Cutoff) (string, dbx.Params, error) {
	if cutoff == nil {
		return "true", dbx.Params{}, nil
	}
	at := slices.IndexFunc(t.columns, func(c Column) bool { return c.Name == cutoff.Column && c.holdsDate() })
	if at < 0 {
		return "", nil, problem.BadRequest(fmt.Sprintf("%q is not a date column of %s", cutoff.Column, t.name))
	}
	if cutoff.Before == nil {
		return "", nil, problem.BadRequest("before is required with a column")
	}
	column, params := quote(cutoff.Column), dbx.Params{"before": *cutoff.Before}
	switch t.columns[at].Type {
	case "integer", "bigint", "numeric": // already Unix milliseconds
		return column + " < CAST({:before} AS bigint)", params, nil
	case "timestamp without time zone": // stored as UTC
		column += " AT TIME ZONE 'UTC'"
	default:
		column = "CAST(" + column + " AS timestamptz)"
	}
	return column + " < to_timestamp(CAST({:before} AS bigint) / 1000.0)", params, nil
}

// referencesSQL lists the foreign keys that point at a table. A key can span
// several columns, hence the lists. on_delete is Postgres's own letter for what
// happens to the pointing row: c deletes it, n and d empty its column.
const referencesSQL = `
SELECT child.relname AS child, k.on_delete::text AS on_delete,
	string_agg(f.attname, ', ' ORDER BY p.position) AS label,
	string_agg(quote_ident(f.attname), ', ' ORDER BY p.position) AS from_columns,
	string_agg(quote_ident(r.attname), ', ' ORDER BY p.position) AS to_columns
FROM (SELECT oid, conrelid, confrelid, conkey, confkey, confdeltype AS on_delete FROM pg_constraint WHERE contype = 'f') k
JOIN pg_class child ON child.oid = k.conrelid
JOIN pg_class parent ON parent.oid = k.confrelid
JOIN pg_namespace n ON n.oid = parent.relnamespace AND n.nspname = 'public'
CROSS JOIN LATERAL unnest(k.conkey, k.confkey) WITH ORDINALITY AS p (from_number, to_number, position)
JOIN pg_attribute f ON f.attrelid = k.conrelid AND f.attnum = p.from_number
JOIN pg_attribute r ON r.attrelid = k.confrelid AND r.attnum = p.to_number
WHERE parent.relname = {:table}
GROUP BY k.oid, child.relname, k.on_delete
ORDER BY child.relname, label`

// planTruncate works out what a truncate would delete. The preview and the
// truncate itself both use it, so they cannot disagree about the rules.
func planTruncate(db dbx.Builder, name string, cutoff *Cutoff) (TruncatePreview, error) {
	t, err := find(db, name)
	if err != nil {
		return TruncatePreview{}, err
	}
	// Empty slices, not nil ones: nil would become null in the JSON.
	plan := TruncatePreview{Table: t.name, Mode: t.mode, CutoffColumns: []string{}, BlockedBy: []Reference{}, Cascades: []Reference{}}
	if t.mode == modeReadOnly {
		return plan, nil
	}
	for _, column := range t.columns {
		if column.holdsDate() {
			plan.CutoffColumns = append(plan.CutoffColumns, column.Name)
		}
	}
	if plan.where, plan.params, err = t.older(cutoff); err != nil {
		return plan, err
	}
	from := " FROM " + quote(t.name) + " WHERE " + plan.where
	if err := db.NewQuery("SELECT COUNT(*)" + from).Bind(plan.params).Row(&plan.Rows); err != nil {
		return plan, fmt.Errorf("count rows: %w", err)
	}

	var keys []struct {
		Child       string `db:"child"`
		OnDelete    string `db:"on_delete"`
		Label       string `db:"label"`
		FromColumns string `db:"from_columns"`
		ToColumns   string `db:"to_columns"`
	}
	if err := db.NewQuery(referencesSQL).Bind(dbx.Params{"table": t.name}).All(&keys); err != nil {
		return plan, fmt.Errorf("list references: %w", err)
	}
	for _, key := range keys {
		if key.OnDelete == "n" || key.OnDelete == "d" {
			continue // the pointing row stays
		}
		found := Reference{Table: key.Child, Column: key.Label}
		count := "SELECT COUNT(*) FROM " + quote(key.Child) + " WHERE (" + key.FromColumns + ") IN (SELECT " + key.ToColumns + from + ")"
		if err := db.NewQuery(count).Bind(plan.params).Row(&found.Rows); err != nil {
			return plan, fmt.Errorf("count references: %w", err)
		}
		switch {
		case found.Rows == 0:
		case key.OnDelete != "c" || slices.Contains(keep, key.Child):
			plan.BlockedBy = append(plan.BlockedBy, found)
		default:
			plan.Cascades = append(plan.Cascades, found)
		}
	}
	return plan, nil
}

// PreviewTruncate counts what Truncate would delete. It changes nothing.
func (s Store) PreviewTruncate(ctx context.Context, name string, cutoff *Cutoff) (TruncatePreview, error) {
	plan, err := planTruncate(s.DB.WithContext(ctx), name, cutoff)
	return plan, explain(err)
}

// Truncate deletes a table's rows, or only those older than the cutoff. confirm
// must be the table's name, typed by the admin.
//
// It uses DELETE, not SQL's TRUNCATE: that one cannot take a cutoff, and with
// CASCADE it empties every table that points here, whoever the rows belong to.
func (s Store) Truncate(ctx context.Context, name, confirm string, cutoff *Cutoff) (Truncation, error) {
	done := Truncation{Mode: modeDirect}
	err := s.DB.WithContext(ctx).TransactionalContext(ctx, nil, func(tx *dbx.Tx) error {
		if err := lockEvents(tx); err != nil {
			return err
		}
		// Planned again here, inside the lock: the preview may be minutes old.
		plan, err := planTruncate(tx, name, cutoff)
		if err != nil {
			return err
		}
		if confirm != plan.Table {
			return problem.BadRequest("Type the table name to confirm")
		}
		if plan.Mode == modeReadOnly {
			return problem.BadRequest(plan.Table + " is read-only")
		}
		if len(plan.BlockedBy) > 0 {
			first := plan.BlockedBy[0]
			return problem.BadRequest(fmt.Sprintf("%d row(s) in %s still reference these rows, so nothing was deleted", first.Rows, first.Table))
		}
		result, err := tx.NewQuery("DELETE FROM " + quote(plan.Table) + " WHERE " + plan.where).Bind(plan.params).Execute()
		if err != nil {
			return err
		}
		done.Deleted, err = result.RowsAffected()
		return err
	})
	return done, explain(err)
}
