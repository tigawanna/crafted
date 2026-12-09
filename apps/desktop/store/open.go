package store

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"path/filepath"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
	// A blank import (`_`) runs the package's init() without using its names.
	// tursogo's init registers the "turso" driver with database/sql, which is
	// how es.OpenSQLPool can find Driver: "turso". It calls Turso's Rust
	// engine through purego, so the build still needs no cgo.
	_ "turso.tech/database/tursogo"
)

// opened bundles everything that lives exactly as long as one open database.
// Lowercase name = unexported: only code in package store can use it.
type opened struct {
	engine *es.Engine               // event log + sync
	pool   *sql.DB                  // connection pool; reads go straight here
	tables map[string]*es.JSONTable // collection id → its table
	auto   *es.AutoSync             // nil when there is no transport
}

// openEngine creates the file and schema if needed and opens the engine with
// one JSONTable per collection.
func openEngine(ctx context.Context, path string, specs []CollectionSpec, cfg es.Config) (*opened, error) {
	// 0o700 is an octal permission: owner-only read/write/execute.
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return nil, fmt.Errorf("store: create data dir: %w", err)
	}
	pool, err := es.OpenSQLPool(es.ConnOptions{
		Driver: "turso",
		DSN:    path,
		Pragmas: []string{
			"PRAGMA journal_mode = WAL", // readers don't block the writer
			"PRAGMA foreign_keys = ON",
			"PRAGMA busy_timeout = 5000", // wait up to 5s for a lock, don't fail at once
		},
		MaxOpenConns: 4,
	})
	if err != nil {
		return nil, err
	}
	// From here on, every failure path closes the pool. `_ =` says "I know
	// Close returns an error and I'm deliberately ignoring it": the original
	// error is the one worth returning.
	if err := es.EnsureSchema(ctx, pool, es.DefaultSchemaPrefix); err != nil {
		_ = pool.Close()
		return nil, err
	}

	// make(T, len, cap) preallocates; the slices start empty with room for
	// len(specs) items so append never has to grow them.
	tables := make(map[string]*es.JSONTable, len(specs))
	list := make([]*es.JSONTable, 0, len(specs))
	stores := make([]es.RowStore, 0, len(specs))
	for _, spec := range specs {
		table := &es.JSONTable{Name: spec.ID, LocalOnly: spec.LocalOnly}
		tables[spec.ID] = table
		list = append(list, table)
		// The same pointer goes in as an es.RowStore (an interface), which is
		// what es.Open wants. Go slices don't convert []*JSONTable to
		// []RowStore automatically, hence the second slice.
		stores = append(stores, table)
	}
	// `list...` spreads a slice into a variadic parameter (like JS ...list).
	if err := es.EnsureJSONTables(ctx, pool, list...); err != nil {
		_ = pool.Close()
		return nil, err
	}
	if err := ensureEmbeddingsTable(ctx, pool); err != nil { // vectors.go
		_ = pool.Close()
		return nil, err
	}
	engine, err := es.Open(ctx, es.NewDB(pool), cfg, stores...)
	if err != nil {
		_ = pool.Close()
		return nil, err
	}
	return &opened{engine: engine, pool: pool, tables: tables}, nil
}

// close shuts the engine, then the pool. Both always run; the first error wins.
func (o *opened) close() error {
	engineErr := o.engine.Close()
	poolErr := o.pool.Close()
	if engineErr != nil {
		return engineErr
	}
	return poolErr
}
