package store

import "sort"

// CollectionNames lists the collections the page opened, sorted, or an error
// before Open. It is a package-level function on purpose: Wails binds every
// exported method of a registered service, and only Go code (the MCP server)
// needs this.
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
