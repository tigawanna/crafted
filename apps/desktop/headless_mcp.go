package main

import (
	"context"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"

	"github.com/adrg/xdg"
	"github.com/tigawanna/crafted/apps/desktop/internal/applog"
	"github.com/tigawanna/crafted/apps/desktop/internal/buildinfo"
	"github.com/tigawanna/crafted/apps/desktop/internal/embeddings"
	"github.com/tigawanna/crafted/apps/desktop/internal/mcpserver"
	"github.com/tigawanna/crafted/apps/desktop/internal/store"
)

// runHeadlessMCP is `cravfted mcp`: the MCP tools over stdin/stdout with no
// window, no WebView and no Wails app. main calls it before any Wails setup.
// MCP clients start it as a command, e.g. in Claude Desktop's config:
// {"command": "/path/to/cravfted", "args": ["mcp"]}.
//
// stdout carries the protocol, so nothing else may print there; applog
// writes to stderr and the log file. Returns the process exit code.
func runHeadlessMCP() int {
	logger, _, logFile := applog.Open("CraVfted")
	defer logFile.Close()

	// signal.NotifyContext cancels ctx on Ctrl+C or SIGTERM, which ends
	// RunStdio cleanly (the deferred closes still run).
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	err := mcpserver.RunStdio(ctx, mcpserver.StdioOptions{
		Addr: mcpserver.Addr(),
		Log:  logger,
		// Called only when no app answers: open the same library file the
		// app uses, with no sync transport (the app pushes what we write
		// next time it syncs) and no write compaction (the app may start
		// and push while we run).
		Open: func() (mcpserver.Deps, func(), error) {
			storeService := store.NewService(filepath.Join(xdg.DataHome, "CraVfted", "local.db"), nil, logger)
			store.SetCompactOnWrite(storeService, false)
			specs, err := store.AppCollectionSpecs()
			if err == nil {
				err = storeService.Open(specs)
			}
			if err != nil {
				return mcpserver.Deps{}, func() {}, err
			}
			// Search by meaning loads the downloaded model on first use; the
			// indexer is never started here, so no background work runs.
			models, indexer := newEmbeddings(storeService, logger)
			search := embeddings.NewService(models, indexer)
			closeLibrary := func() {
				_ = models.Close()
				_ = storeService.ServiceShutdown()
			}
			return mcpserver.Deps{Store: storeService, Search: search.Search, Version: buildinfo.Version}, closeLibrary, nil
		},
	})
	if err != nil {
		logger.Error("mcp stopped", "error", err)
		return 1
	}
	return 0
}
