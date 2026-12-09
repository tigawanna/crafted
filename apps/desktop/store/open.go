package store

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"path/filepath"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
	_ "modernc.org/sqlite" // pure Go SQLite, no cgo
)

type opened struct {
	engine *es.Engine
	pool   *sql.DB
	tables map[string]*es.JSONTable
	auto   *es.AutoSync
}

// openEngine creates the file and schema if needed and opens the engine with
// one JSONTable per collection.
func openEngine(ctx context.Context, path string, specs []CollectionSpec, cfg es.Config) (*opened, error) {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return nil, fmt.Errorf("store: create data dir: %w", err)
	}
	pool, err := es.OpenSQLPool(es.ConnOptions{
		Driver: "sqlite",
		DSN:    path,
		Pragmas: []string{
			"PRAGMA journal_mode = WAL",
			"PRAGMA foreign_keys = ON",
			"PRAGMA busy_timeout = 5000",
		},
		MaxOpenConns: 4,
	})
	if err != nil {
		return nil, err
	}
	if err := es.EnsureSchema(ctx, pool, es.DefaultSchemaPrefix); err != nil {
		_ = pool.Close()
		return nil, err
	}

	tables := make(map[string]*es.JSONTable, len(specs))
	list := make([]*es.JSONTable, 0, len(specs))
	stores := make([]es.RowStore, 0, len(specs))
	for _, spec := range specs {
		table := &es.JSONTable{Name: spec.ID, LocalOnly: spec.LocalOnly}
		tables[spec.ID] = table
		list = append(list, table)
		stores = append(stores, table)
	}
	if err := es.EnsureJSONTables(ctx, pool, list...); err != nil {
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

func (o *opened) close() error {
	engineErr := o.engine.Close()
	poolErr := o.pool.Close()
	if engineErr != nil {
		return engineErr
	}
	return poolErr
}
