package store

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sync"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// Service is the bound Wails service. The engine opens on the frontend's first
// Open call, with the collection list from its configs.
//
// Wails binds every exported method (capitalized name) of a registered service
// and generates a TypeScript function for it. That is why helpers that must
// not reach the frontend are lowercase (current, table) or plain package
// functions (SetSyncGate).
type Service struct {
	// Set once in NewService / ServiceStartup, then only read.
	path      string
	transport es.Transport     // an interface: nil means "no sync configured"
	target    *targetTransport // the same value as transport (nil with it); picks the server
	secrets   secretStore      // the custom server's token (OS keychain)
	log       *slog.Logger
	emit      func(es.Change) // function-typed field: a callback
	emitState func(es.SyncStatus)
	// onChange is Go's own view of every change (OnChange), for the
	// embeddings indexer. Set once from main.go before the app runs.
	onChange func(es.Change)

	// mu guards every field below it. Wails calls methods from many goroutines
	// at once, so shared state needs a lock. A sync.Mutex works from its zero
	// value: no constructor needed.
	mu      sync.Mutex
	db      *opened // nil until Open, and again after shutdown
	unsub   func()
	closed  bool
	canSync func() bool
	access  *AccessCheck // the official server's sync preflight; nil: none
	// switching is true while SetSyncTarget moves the library to another
	// server; the gate stays shut and Sync refuses so nothing runs mid-move.
	switching bool
	// noCompact turns off the engine's write compaction, for a second
	// process (headless `cravfted mcp`) that may write while the app pushes:
	// compaction could fold an event the app is mid-push, and only the app
	// knows which those are. Set before Open (SetCompactOnWrite).
	noCompact bool

	// background counts maintenance goroutines so shutdown can wait for
	// them (see onSyncComplete). It is not guarded by mu: a WaitGroup is
	// safe to use from many goroutines on its own.
	background sync.WaitGroup
}

// NewService stores the database at path. transport may be nil (no sync).
// Go has no constructors; a New... function returning a pointer is the idiom.
//
// A non-nil transport is wrapped in a targetTransport, so Settings can later
// point sync at a custom server without reopening the engine.
func NewService(path string, transport es.Transport, log *slog.Logger) *Service {
	s := &Service{path: path, log: log, secrets: keychainSecrets{}}
	if transport != nil {
		s.target = &targetTransport{official: transport}
		s.transport = s.target
	}
	return s
}

// ServiceStartup is a Wails lifecycle hook, called once when the app starts.
// The `_` names mean "this parameter is required by the interface but unused".
func (s *Service) ServiceStartup(_ context.Context, _ application.ServiceOptions) error {
	s.emit = func(change es.Change) {
		// `if x := ...; cond` scopes x to the if block only.
		if app := application.Get(); app != nil {
			app.Event.Emit(ChangedEvent, change)
		}
	}
	s.emitState = func(status es.SyncStatus) {
		if app := application.Get(); app != nil {
			app.Event.Emit(StatusEvent, status)
		}
	}
	// Open now rather than when the page asks, so the MCP server can read
	// and write before (or without) a window. The page's own Open call
	// becomes a no-op. A failure is logged, not returned: returning it would
	// stop the app, and the page's Open retries and shows the error.
	specs, err := AppCollectionSpecs()
	if err == nil {
		err = s.Open(specs)
	}
	if err != nil && s.log != nil {
		s.log.Error("store: open at startup failed", "error", err)
	}
	return nil
}

// ServiceShutdown is the Wails hook for app exit.
//
// Only the state swap happens under the lock. After it, nothing can start new
// work: current() and onSyncComplete both see s.db == nil. Stopping auto-sync waits for its
// goroutine to finish, and that goroutine calls back into the service
// (gateOpen, onSyncComplete → current), which both take s.mu. Waiting while
// holding the lock would deadlock: we wait for it, it waits for the lock.
func (s *Service) ServiceShutdown() error {
	s.mu.Lock()
	s.closed = true
	db, unsub := s.db, s.unsub // take local copies...
	s.db, s.unsub = nil, nil   // ...so later calls see "not open"
	s.mu.Unlock()

	if db == nil {
		return nil
	}
	if unsub != nil {
		unsub()
	}
	if db.auto != nil {
		db.auto.Stop() // waits for the auto-sync goroutine to exit
	}
	s.background.Wait() // waits for any maintain goroutine to finish
	return db.close()
}

// Path is where the database file lives.
func (s *Service) Path() string { return s.path }

// Open opens the engine with these collections. Calling it again with the same
// app is a no-op.
func (s *Service) Open(specs []CollectionSpec) error {
	s.mu.Lock()
	// defer runs when the function returns, on every return path. It is the
	// usual way to pair Lock/Unlock or Open/Close so you cannot forget one.
	defer s.mu.Unlock()
	if s.closed {
		return es.ErrClosed
	}
	if s.db != nil {
		return nil
	}
	cfg := es.DefaultConfig()
	cfg.Transport = s.transport
	if s.noCompact {
		cfg.CompactOnWrite = false
	}
	if s.log != nil {
		cfg.Logger = s.log
	}
	// A method value: s.onSyncComplete is a func that remembers s.
	cfg.Hooks.OnSyncComplete = s.onSyncComplete
	db, err := openEngine(context.Background(), s.path, specs, cfg)
	if err != nil {
		return err
	}
	s.db = db
	if err := s.loadTarget(db); err != nil && s.log != nil {
		// A broken saved target falls back to the official server rather
		// than leaving the library unable to open.
		s.log.Warn("store: custom sync target not loaded", "error", err)
	}
	// The func literal is a closure: it captures s and reads s.emit when it
	// runs, not when it is created.
	// The window needs to hear about rows other processes write too (the
	// headless MCP command); external.go polls for those. The headless
	// process itself has no window (s.emit is nil), so it skips the watch.
	var watch *externalWatch
	if s.emit != nil {
		watch = newExternalWatch()
	}
	unsubChanges := db.engine.SubscribeChanges(func(change es.Change) {
		if watch != nil && change.Origin == "local" {
			watch.markOwn(change.EventID)
		}
		if s.emit != nil {
			s.emit(change)
		}
		if s.onChange != nil {
			s.onChange(change)
		}
	})
	unsubStatus := db.engine.SubscribeSyncStatus(func(status es.SyncStatus) {
		if s.emitState != nil {
			s.emitState(status)
		}
	})
	// Shutdown calls one unsub, so this closure bundles all three. It captures
	// the local funcs, which stay alive as long as the closure does.
	stopWatch := func() {}
	if watch != nil {
		stopWatch = s.startExternalWatch(db, watch)
	}
	s.unsub = func() {
		unsubChanges()
		unsubStatus()
		stopWatch()
	}
	s.startAutoSync(db)
	return nil
}

// current returns the open database, or an error before Open / after shutdown.
// Callers keep the returned pointer and work without holding the lock.
func (s *Service) current() (*opened, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.db == nil {
		return nil, errors.New("store: not open")
	}
	return s.db, nil
}

// List returns every row of a collection.
func (s *Service) List(collection string) ([]es.Payload, error) {
	return s.Query(collection, es.Query{}) // es.Query{} is the zero value: no filter
}

// Apply runs every op in one transaction; each touched row nets to one event.
// If the callback returns an error the engine rolls the whole batch back.
func (s *Service) Apply(ops []Op) error {
	db, err := s.current()
	if err != nil {
		return err
	}
	ctx := context.Background()
	return db.engine.Write(ctx, func(w *es.Writer) error {
		for _, op := range ops { // range gives (index, value); _ drops the index
			var err error // shadows the outer err on purpose: one per op
			// Go's switch does not fall through, so no `break` is needed.
			switch op.Type {
			case OpInsert:
				err = w.Insert(ctx, op.Collection, op.Row)
			case OpUpdate:
				err = w.Update(ctx, op.Collection, op.Key, op.Row)
			case OpDelete:
				err = w.Delete(ctx, op.Collection, op.Key)
			default:
				err = fmt.Errorf("store: unknown op %q", op.Type)
			}
			if err != nil {
				// %w wraps err, so callers can still match it with errors.Is.
				return fmt.Errorf("%s %s/%s: %w", op.Type, op.Collection, op.Key, err)
			}
		}
		return nil
	})
}
