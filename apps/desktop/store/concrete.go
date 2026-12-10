package store

import (
	"context"

	"github.com/pocketbase/dbx"
)

// Generic vs concrete reads.
//
// Query / Count / Get (query.go) are the generic accessor: they take a
// collection name, pick its table at run time and return payload maps. Keep
// them for code that treats every collection alike: sync and the frontend's
// collection-level data access.
//
// A read that is specific to one feature (a join, an aggregate, a report) is
// written concretely instead: a named function that builds the query with
// dbx and scans into the generated row structs in store/models, e.g.
//
//	var jobs []models.Job
//	err := q.Select().From(models.Job{}.TableName()).
//		Where(dbx.HashExp{models.JobCols.Status: "saved"}).
//		OrderBy(models.JobCols.UpdatedAt + " DESC").
//		All(&jobs)
//
// A dropped or renamed column then breaks the Go build (models_gen.go is
// regenerated from Drizzle) instead of failing at run time. dbx binds every
// value as a parameter, so values never become SQL text.
//
// Reads only: writes always go through the engine (Apply), so each change is
// an event that sync can replay.

// builder returns the query builder for the open database, bound to ctx so a
// cancelled caller stops its query. Lowercase on purpose: Wails only binds
// exported methods, and a builder is not something the frontend can use.
func (s *Service) builder(ctx context.Context) (*dbx.DB, error) {
	db, err := s.current()
	if err != nil {
		return nil, err
	}
	return db.builder.WithContext(ctx), nil
}
