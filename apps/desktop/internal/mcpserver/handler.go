package mcpserver

import (
	"log/slog"
	"net/http"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/tigawanna/crafted/apps/desktop/internal/store"
)

// Path is where the MCP endpoint is served: http://127.0.0.1:<port>/mcp.
const Path = "/mcp"

// storeLibrary adapts *store.Service to Library. Embedding the pointer
// (a field with a type but no name) promotes its methods, so Count comes
// for free; only Names is added here.
type storeLibrary struct {
	*store.Service
}

func (l storeLibrary) Names() ([]string, error) {
	return store.CollectionNames(l.Service)
}

// HandlerOptions configures NewHandler.
type HandlerOptions struct {
	Library Library
	Version string
	Log     *slog.Logger
}

// NewHandler is the MCP endpoint over Streamable HTTP, with the app's tools
// registered. It is an ordinary http.Handler, so tests can drive it with
// httptest instead of opening a port.
func NewHandler(opts HandlerOptions) http.Handler {
	server := mcp.NewServer(&mcp.Implementation{
		Name:    "cravfted",
		Title:   "CraVfted desktop",
		Version: opts.Version,
	}, nil)
	addLibraryCounts(server, opts.Library)

	// One server for every session: the tools keep no per-client state.
	// The SDK already refuses localhost requests whose Host header isn't
	// localhost (DNS-rebinding protection), so that stays on.
	streamable := mcp.NewStreamableHTTPHandler(func(*http.Request) *mcp.Server { return server }, &mcp.StreamableHTTPOptions{
		Logger: opts.Log,
	})

	mux := http.NewServeMux()
	mux.Handle(Path, rejectBrowsers(streamable))
	return mux
}

// rejectBrowsers refuses any request that carries an Origin header. MCP
// clients (Claude Code, Claude Desktop) don't send one; a web page always
// does, so this stops a site in the user's browser from calling the tools.
func rejectBrowsers(next http.Handler) http.Handler {
	// http.HandlerFunc is a function type with a ServeHTTP method, so a
	// plain closure becomes an http.Handler by conversion.
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Origin") != "" {
			http.Error(w, "browser requests are not accepted", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}
