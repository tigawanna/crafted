package mcpserver

import (
	"log/slog"
	"net/http"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/tigawanna/crafted/apps/desktop/internal/store"
)

// Path is where the MCP endpoint is served: http://127.0.0.1:<port>/mcp.
const Path = "/mcp"

// Deps is what the tools work with.
type Deps struct {
	Store   *store.Service
	Search  SearchFunc // nil: semantic_search answers that it is off
	Version string
	Log     *slog.Logger
	// OnActivity hears about every tool call after it ran; nil when there is
	// no window to tell. It runs on the call's goroutine, so it must be quick.
	OnActivity func(Activity)

	validator *validator // built by NewHandler from the embedded row schemas
}

const instructions = `CraVfted is the user's résumé and job-search library, stored on this device.
Read freely: list_collections, then query_collection, get_rows and
semantic_search. A résumé picks items from a shared library (experiences and
their bullets, skills, education, projects, contacts) through its layout.
Write only through save_job, save_resume and write_rows. Every write is checked
against the app's own row schemas and references; a rejected call writes
nothing, so read the error, fix the input and try again. Show the user what you
are about to save before calling a write tool.
The user may have the app open and be watching: your edits show there at once,
and they may edit the same résumé while you work. Make one change per call
rather than one large rewrite, read a row again before changing it, and call
finish_work when you are done.
Before writing résumé wording (bullets, summaries), read the user's assistant
skills (query_collection assistantSkill) and follow them: they hold the
user's rules for tense, verbs and which facts may be added.`

// newServer builds the MCP server with every tool registered. The HTTP
// endpoint (NewHandler) and the stdio command (RunStdio) both serve it.
func newServer(deps Deps) (*mcp.Server, error) {
	v, err := newValidator()
	if err != nil {
		return nil, err
	}
	deps.validator = v
	server := mcp.NewServer(&mcp.Implementation{
		Name:    "cravfted",
		Title:   "CraVfted desktop",
		Version: deps.Version,
	}, &mcp.ServerOptions{Instructions: instructions})
	if deps.OnActivity != nil {
		server.AddReceivingMiddleware(watchCalls(deps.OnActivity))
	}
	addReadTools(server, deps)
	addSaveJob(server, deps)
	addSaveResume(server, deps)
	addWriteRows(server, deps)
	addFinishWork(server)
	return server, nil
}

// NewHandler is the MCP endpoint over Streamable HTTP. It is an ordinary
// http.Handler, so tests can drive it with httptest instead of opening a port.
func NewHandler(deps Deps) (http.Handler, error) {
	server, err := newServer(deps)
	if err != nil {
		return nil, err
	}
	// One server for every session: the tools keep no per-client state.
	// The SDK already refuses localhost requests whose Host header isn't
	// localhost (DNS-rebinding protection), so that stays on.
	streamable := mcp.NewStreamableHTTPHandler(func(*http.Request) *mcp.Server { return server }, &mcp.StreamableHTTPOptions{
		Logger: deps.Log,
	})

	mux := http.NewServeMux()
	mux.Handle(Path, rejectBrowsers(streamable))
	return mux, nil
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
