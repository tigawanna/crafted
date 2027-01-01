package events

import (
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"testing"

	"github.com/tigawanna/crafted/apps/go-api/internal/testdb"
)

// A collection added in Nest but not here would be refused for good on push.
func TestCollectionsMatchNest(t *testing.T) {
	source, err := os.ReadFile(filepath.Join(testdb.RepoRoot(), "apps/nest/src/admin/tables/admin-table-registry.ts"))
	if err != nil {
		t.Fatal(err)
	}
	block := regexp.MustCompile(`(?s)export const tablesByCollection = \{(.*?)\}`).FindSubmatch(source)
	if block == nil {
		t.Fatal("tablesByCollection not found; has the registry moved?")
	}
	var nest []string
	for _, name := range regexp.MustCompile(`\w+`).FindAllString(string(block[1]), -1) {
		if !slices.Contains(localOnly, name) {
			nest = append(nest, name)
		}
	}
	var here []string
	for name := range synced {
		here = append(here, name)
	}
	slices.Sort(nest)
	slices.Sort(here)
	if !slices.Equal(nest, here) {
		t.Fatalf("collections differ\nnest: %v\nhere: %v", nest, here)
	}
}
