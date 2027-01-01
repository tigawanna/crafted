package admin

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/database"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
)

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
		if err := lockEvents(tx); err != nil {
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
	return explain(err)
}

// lockEvents takes the lock compaction takes too, and pushes share: until the
// transaction ends, nobody writes events for rows that are being changed.
// See events.lockUser.
func lockEvents(tx *dbx.Tx) error {
	_, err := tx.NewQuery(`SELECT pg_advisory_xact_lock(hashtext('ajr:event-log'))`).Execute()
	return err
}

// explain passes on Postgres's own words when it refused the statement. They
// are the useful answer here, and the reader is an admin.
func explain(err error) error {
	if database.IsRejected(err) {
		return problem.BadRequest("The database refused this change: " + err.Error())
	}
	return err
}
