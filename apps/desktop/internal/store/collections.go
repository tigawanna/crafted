package store

import (
	"slices"
	"sort"
	"strings"

	"github.com/tigawanna/crafted/apps/desktop/internal/store/tables"
)

// CollectionNames lists the collections the store has open, sorted, or an
// error before Open. It is a package-level function on purpose: Wails binds
// every exported method of a registered service, and only Go code (the MCP
// server) needs this.
func CollectionNames(s *Service) ([]string, error) {
	db, err := s.current()
	if err != nil {
		return nil, err
	}
	names := make([]string, 0, len(db.readers))
	// Ranging over a map visits keys in random order, so sort for a stable answer.
	for name := range db.readers {
		names = append(names, name)
	}
	sort.Strings(names)
	return names, nil
}

// AppCollectionSpecs is the list the page passes to Open, built from the
// generated row-schemas.json: every app collection, with the page's
// local-only flags. Go uses it to open the store without waiting for the
// window, so outside agents can read and write with no page running.
func AppCollectionSpecs() ([]CollectionSpec, error) {
	schemas, err := tables.LoadRowSchemas()
	if err != nil {
		return nil, err
	}
	specs := make([]CollectionSpec, 0, len(schemas.Collections))
	for id := range schemas.Collections {
		specs = append(specs, CollectionSpec{ID: id, LocalOnly: slices.Contains(schemas.LocalOnly, id)})
	}
	// slices.SortFunc sorts in place with a comparison function (negative:
	// a before b), which strings.Compare already is.
	slices.SortFunc(specs, func(a, b CollectionSpec) int { return strings.Compare(a.ID, b.ID) })
	return specs, nil
}

// SetCompactOnWrite turns the engine's write compaction on (the default) or
// off. Call it before Open. Package-level so Wails doesn't bind it.
func SetCompactOnWrite(s *Service, on bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.noCompact = !on
}
