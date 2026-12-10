package tables

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

// breakpoint separates statements in drizzle-kit output (and in local.sql).
// Drivers run one statement per Exec, so each file is split on it.
const breakpoint = "--> statement-breakpoint"

// ErrLegacyLayout means the database file still holds the JSON-collection
// tables from before the typed schema. Its rows can't be migrated in place.
var ErrLegacyLayout = errors.New("tables: local database uses the old JSON layout")

// journal is drizzle-kit's migrations/meta/_journal.json. Only the tags
// matter: each names one migrations/<tag>.sql file, in order.
type journal struct {
	Entries []struct {
		Tag string `json:"tag"`
	} `json:"entries"`
}

// Migrate brings the database up to the embedded schema: local.sql first
// (it also creates the migrations ledger), then every Drizzle migration the
// ledger has not recorded, each in its own transaction.
func (c *Catalog) Migrate(ctx context.Context, db *sql.DB) error {
	if err := execScript(ctx, db, localSQL); err != nil {
		return fmt.Errorf("tables: local.sql: %w", err)
	}
	raw, err := migrationsFS.ReadFile("migrations/meta/_journal.json")
	if err != nil {
		return fmt.Errorf("tables: read journal: %w", err)
	}
	var j journal
	if err := json.Unmarshal(raw, &j); err != nil {
		return fmt.Errorf("tables: parse journal: %w", err)
	}
	applied, err := appliedTags(ctx, db)
	if err != nil {
		return err
	}
	if len(applied) == 0 {
		if err := c.checkNotLegacy(ctx, db); err != nil {
			return err
		}
	}
	for _, entry := range j.Entries {
		if applied[entry.Tag] {
			continue
		}
		if err := applyMigration(ctx, db, entry.Tag); err != nil {
			return err
		}
	}
	return nil
}

func applyMigration(ctx context.Context, db *sql.DB, tag string) error {
	script, err := migrationsFS.ReadFile("migrations/" + tag + ".sql")
	if err != nil {
		return fmt.Errorf("tables: read migration %s: %w", tag, err)
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	// Rollback after a successful Commit is a no-op that returns
	// sql.ErrTxDone, so deferring it covers every early return below.
	defer func() { _ = tx.Rollback() }()
	if err := execScript(ctx, tx, string(script)); err != nil {
		return fmt.Errorf("tables: migration %s: %w", tag, err)
	}
	if _, err := tx.ExecContext(ctx,
		"INSERT INTO desktop_migrations (tag, applied_at) VALUES (?, ?)",
		tag, time.Now().UnixMilli()); err != nil {
		return fmt.Errorf("tables: record migration %s: %w", tag, err)
	}
	return tx.Commit()
}

// execer is satisfied by both *sql.DB and *sql.Tx. Go interfaces are
// implicit: any type with these methods fits, without declaring it.
type execer interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

func execScript(ctx context.Context, db execer, script string) error {
	for _, statement := range strings.Split(script, breakpoint) {
		if strings.TrimSpace(stripComments(statement)) == "" {
			continue
		}
		if _, err := db.ExecContext(ctx, statement); err != nil {
			return err
		}
	}
	return nil
}

// stripComments drops "--" line comments so a chunk holding only comments
// counts as empty.
func stripComments(statement string) string {
	lines := strings.Split(statement, "\n")
	kept := lines[:0] // reuses the backing array: filtering in place
	for _, line := range lines {
		if !strings.HasPrefix(strings.TrimSpace(line), "--") {
			kept = append(kept, line)
		}
	}
	return strings.Join(kept, "\n")
}

func appliedTags(ctx context.Context, db *sql.DB) (map[string]bool, error) {
	rows, err := db.QueryContext(ctx, "SELECT tag FROM desktop_migrations")
	if err != nil {
		return nil, fmt.Errorf("tables: read ledger: %w", err)
	}
	defer rows.Close()
	applied := map[string]bool{}
	for rows.Next() {
		var tag string
		if err := rows.Scan(&tag); err != nil {
			return nil, err
		}
		applied[tag] = true
	}
	return applied, rows.Err()
}

// checkNotLegacy refuses a file from the JSON-collection layout, whose
// tables share names with the typed ones but hold (row_key, payload).
func (c *Catalog) checkNotLegacy(ctx context.Context, db *sql.DB) error {
	for _, name := range c.tableNames() {
		var found int
		err := db.QueryRowContext(ctx,
			"SELECT COUNT(*) FROM pragma_table_info(?) WHERE name = 'payload'", name).Scan(&found)
		if err != nil {
			return fmt.Errorf("tables: inspect %s: %w", name, err)
		}
		if found > 0 {
			return fmt.Errorf("%w (table %s); delete the local.db files to start fresh, then sync", ErrLegacyLayout, name)
		}
	}
	return nil
}
