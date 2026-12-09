package store

import (
	"context"
	"fmt"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// table looks up one collection's table. Go functions can return several
// values; the last one being an error is the convention, and on error the
// others are zero values (nil here) that the caller must not use.
func (s *Service) table(collection string) (*opened, *es.JSONTable, error) {
	db, err := s.current()
	if err != nil {
		return nil, nil, err
	}
	// The "comma ok" form: ok is false when the key is missing. A plain
	// db.tables[collection] would silently return nil instead.
	table, ok := db.tables[collection]
	if !ok {
		return nil, nil, fmt.Errorf("store: unknown collection %q", collection)
	}
	return db, table, nil
}

// Reads skip the engine and query SQLite directly through the pool: no event
// is written for a read, and WAL mode lets reads run alongside a write.

// Query runs a generic query against one collection: one binding serves every
// filtered, sorted or paged read the frontend needs.
func (s *Service) Query(collection string, query es.Query) ([]es.Payload, error) {
	db, table, err := s.table(collection)
	if err != nil {
		return nil, err
	}
	// context.Background() is the empty root context: no deadline, never
	// cancelled. Wails bindings don't pass one, so each call starts fresh.
	return table.Query(context.Background(), db.pool, query)
}

// Count returns how many rows of a collection match where (nil: all rows).
// where is a pointer so that "no filter" can be expressed as nil.
func (s *Service) Count(collection string, where *es.Filter) (int, error) {
	db, table, err := s.table(collection)
	if err != nil {
		return 0, err
	}
	return table.Count(context.Background(), db.pool, where)
}

// Get returns one row, or nil when it does not exist.
func (s *Service) Get(collection string, key string) (es.Payload, error) {
	db, table, err := s.table(collection)
	if err != nil {
		return nil, err
	}
	return table.Get(context.Background(), db.pool, key)
}
