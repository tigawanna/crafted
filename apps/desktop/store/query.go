package store

import (
	"context"
	"fmt"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

func (s *Service) table(collection string) (*opened, *es.JSONTable, error) {
	db, err := s.current()
	if err != nil {
		return nil, nil, err
	}
	table, ok := db.tables[collection]
	if !ok {
		return nil, nil, fmt.Errorf("store: unknown collection %q", collection)
	}
	return db, table, nil
}

// Query runs a generic query against one collection: one binding serves every
// filtered, sorted or paged read the frontend needs.
func (s *Service) Query(collection string, query es.Query) ([]es.Payload, error) {
	db, table, err := s.table(collection)
	if err != nil {
		return nil, err
	}
	return table.Query(context.Background(), db.pool, query)
}

// Count returns how many rows of a collection match where (nil: all rows).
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
