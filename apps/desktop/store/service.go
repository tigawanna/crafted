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
type Service struct {
	path      string
	transport es.Transport
	log       *slog.Logger
	emit      func(es.Change)

	mu     sync.Mutex
	db     *opened
	unsub  func()
	closed bool
}

// NewService stores the database at path. transport may be nil (no sync).
func NewService(path string, transport es.Transport, log *slog.Logger) *Service {
	return &Service{path: path, transport: transport, log: log}
}

func (s *Service) ServiceStartup(_ context.Context, _ application.ServiceOptions) error {
	s.emit = func(change es.Change) {
		if app := application.Get(); app != nil {
			app.Event.Emit(ChangedEvent, change)
		}
	}
	return nil
}

func (s *Service) ServiceShutdown() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.closed = true
	if s.db == nil {
		return nil
	}
	if s.unsub != nil {
		s.unsub()
	}
	err := s.db.close()
	s.db = nil
	return err
}

// Path is where the database file lives.
func (s *Service) Path() string { return s.path }

// Open opens the engine with these collections. Calling it again with the same
// app is a no-op.
func (s *Service) Open(specs []CollectionSpec) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed {
		return es.ErrClosed
	}
	if s.db != nil {
		return nil
	}
	cfg := es.DefaultConfig()
	cfg.Transport = s.transport
	if s.log != nil {
		cfg.Logger = s.log
	}
	db, err := openEngine(context.Background(), s.path, specs, cfg)
	if err != nil {
		return err
	}
	s.db = db
	s.unsub = db.engine.SubscribeChanges(func(change es.Change) {
		if s.emit != nil {
			s.emit(change)
		}
	})
	return nil
}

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
	db, err := s.current()
	if err != nil {
		return nil, err
	}
	table, ok := db.tables[collection]
	if !ok {
		return nil, fmt.Errorf("store: unknown collection %q", collection)
	}
	return table.List(context.Background(), db.pool)
}

// Apply runs every op in one transaction; each touched row nets to one event.
func (s *Service) Apply(ops []Op) error {
	db, err := s.current()
	if err != nil {
		return err
	}
	ctx := context.Background()
	return db.engine.Write(ctx, func(w *es.Writer) error {
		for _, op := range ops {
			var err error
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
				return fmt.Errorf("%s %s/%s: %w", op.Type, op.Collection, op.Key, err)
			}
		}
		return nil
	})
}
