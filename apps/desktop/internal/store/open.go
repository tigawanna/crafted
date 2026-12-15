package store

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"path/filepath"

	// liustack/sqlite is SQLite in pure Go (no cgo), and ext/vec adds the
	// vec_* functions vectors.go uses. Its init also registers a "sqlite"
	// driver with database/sql, which this file doesn't use: the vector
	// functions come from an Option, and only a connector made with
	// sqlite.Open / sqlite.NewConnector carries one.
	"github.com/liustack/sqlite"
	"github.com/liustack/sqlite/ext/vec"
	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/desktop/internal/store/tables"
	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// maxOpenConns caps the pool. liustack queues this process's writers for the
// one write lock itself, so more connections mostly mean more parallel reads.
const maxOpenConns = 4

// openPool opens the SQLite file with the vector functions. liustack already
// defaults to what the store needs: WAL (readers don't block the writer),
// BEGIN IMMEDIATE (a transaction takes the write lock up front, so it never
// fails halfway when another writer got in first), and a 5 s busy_timeout.
// Each `_pragma=name(value)` in the name runs on every new connection.
func openPool(path string) (*sql.DB, error) {
	// The Drizzle tables declare foreign keys (to a user table the desktop
	// doesn't have, and parent → child cascades). Enforcing them would reject
	// rows pulled before their parent and cascade deletes that write no
	// events, so the replica would drift from the server. The event log is
	// the integrity authority here. Off is SQLite's default; it's spelled out
	// so nobody turns it on thinking it was forgotten.
	pool, err := sqlite.Open(path+"?_pragma=foreign_keys(0)", vec.Option())
	if err != nil {
		return nil, fmt.Errorf("store: open %s: %w", path, err)
	}
	// sqlite.Open sizes the pool for a server (128 connections). A desktop
	// needs far fewer, and each reading connection keeps up to 2 MB of cache.
	pool.SetMaxOpenConns(maxOpenConns)
	pool.SetMaxIdleConns(maxOpenConns)
	return pool, nil
}

// reader is what Query, Count and Get need from a collection's table. Both
// *tables.Table and *es.JSONTable have these methods, so both satisfy it
// implicitly: Go never needs an "implements" declaration.
type reader interface {
	Query(ctx context.Context, db es.Executor, query es.Query) ([]es.Payload, error)
	Count(ctx context.Context, db es.Executor, where *es.Filter) (int, error)
	Get(ctx context.Context, tx es.Executor, key es.Key) (es.Payload, error)
}

// opened bundles everything that lives exactly as long as one open database.
// Lowercase name = unexported: only code in package store can use it.
type opened struct {
	engine  *es.Engine               // event log + sync
	pool    *sql.DB                  // connection pool; reads go straight here
	builder *dbx.DB                  // query builder over pool, for concrete reads
	readers map[string]reader        // collection id → its table, for reads
	typed   map[string]*tables.Table // the collections with a Drizzle table
	auto    *es.AutoSync             // nil when there is no transport
	synced  []string                 // ids of the collections that sync (not LocalOnly)
}

// openEngine opens the file, brings the schema up to date and starts the
// engine. Each collection gets its Drizzle table (store/tables); a collection
// the Drizzle schema doesn't define, such as settings, gets a JSON table.
func openEngine(ctx context.Context, path string, specs []CollectionSpec, cfg es.Config) (*opened, error) {
	// 0o700 is an octal permission: owner-only read/write/execute.
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return nil, fmt.Errorf("store: create data dir: %w", err)
	}
	catalog, err := tables.LoadCatalog()
	if err != nil {
		return nil, err
	}
	pool, err := openPool(path)
	if err != nil {
		return nil, err
	}
	// From here on, every failure path closes the pool. `_ =` says "I know
	// Close returns an error and I'm deliberately ignoring it": the original
	// error is the one worth returning.
	db, err := prepare(ctx, pool, catalog, specs, cfg)
	if err != nil {
		_ = pool.Close()
		return nil, err
	}
	return db, nil
}

// prepare creates the schema and opens the engine on an open pool.
func prepare(ctx context.Context, pool *sql.DB, catalog *tables.Catalog, specs []CollectionSpec, cfg es.Config) (*opened, error) {
	if err := es.EnsureSchema(ctx, pool, es.DefaultSchemaPrefix); err != nil {
		return nil, err
	}
	if err := catalog.Migrate(ctx, pool); err != nil {
		return nil, err
	}

	// make(T, len, cap) preallocates: the slice starts empty with room for
	// len(specs) items, so append never has to grow it.
	db := &opened{
		pool: pool,
		// dbx wraps the same pool (no second connection). "sqlite" picks
		// dbx's SQL dialect (quoting, LIMIT syntax); it names no driver.
		builder: dbx.NewFromDB(pool, "sqlite"),
		readers: make(map[string]reader, len(specs)),
		typed:   make(map[string]*tables.Table, len(specs)),
	}
	stores := make([]es.RowStore, 0, len(specs))
	var fallback []*es.JSONTable
	for _, spec := range specs {
		if !spec.LocalOnly {
			db.synced = append(db.synced, spec.ID)
		}
		table, ok, err := catalog.Table(spec.ID, spec.LocalOnly)
		if err != nil {
			return nil, err
		}
		if ok {
			db.typed[spec.ID] = table
			db.readers[spec.ID] = table
			stores = append(stores, table)
			continue
		}
		json := &es.JSONTable{Name: spec.ID, LocalOnly: spec.LocalOnly}
		fallback = append(fallback, json)
		db.readers[spec.ID] = json
		stores = append(stores, json)
	}
	// `fallback...` spreads a slice into a variadic parameter (like JS ...list).
	if err := es.EnsureJSONTables(ctx, pool, fallback...); err != nil {
		return nil, err
	}
	engine, err := es.Open(ctx, es.NewDB(pool), cfg, stores...)
	if err != nil {
		return nil, err
	}
	db.engine = engine
	return db, nil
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
