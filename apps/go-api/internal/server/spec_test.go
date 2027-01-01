package server

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"github.com/tigawanna/crafted/apps/go-api/internal/testdb"
)

// specRoutes reads api/openapi.yaml into "METHOD /api/path" -> is it public?
// The file is formatted by a tool, so its indentation is dependable: paths at
// two spaces, methods at four, their fields at six. That saves a YAML library.
func specRoutes(t *testing.T) map[string]bool {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join(testdb.RepoRoot(), "apps/go-api/api/openapi.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	pathLine := regexp.MustCompile(`^  (/\S*):$`)
	methodLine := regexp.MustCompile(`^    (get|post|put|patch|delete):$`)
	routes := map[string]bool{}
	var path, current string
	for line := range strings.Lines(string(raw)) { // yields each line, one at a time
		line = strings.TrimRight(line, "\n")
		if match := pathLine.FindStringSubmatch(line); match != nil {
			path = "/api" + match[1]
		} else if match := methodLine.FindStringSubmatch(line); match != nil {
			current = strings.ToUpper(match[1]) + " " + path
			routes[current] = false
		} else if line == "      security: []" {
			routes[current] = true
		}
	}
	return routes
}

// The Gateway and the web client are built from the spec. A route missing from
// it is unreachable, and one marked public by mistake is open to everyone.
func TestRoutesMatchSpec(t *testing.T) {
	spec := specRoutes(t)
	for _, route := range (&Server{}).routes() {
		public, listed := spec[route.pattern]
		if !listed {
			t.Errorf("%s is not in api/openapi.yaml", route.pattern)
		}
		if public != (route.public != nil) {
			t.Errorf("%s: the spec says public=%v, the server disagrees", route.pattern, public)
		}
		delete(spec, route.pattern)
	}
	for pattern := range spec {
		t.Errorf("%s is in api/openapi.yaml but the server does not have it", pattern)
	}
}
