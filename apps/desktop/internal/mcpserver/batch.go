package mcpserver

import (
	"context"
	"fmt"
	"maps"
	"time"

	"github.com/google/uuid"
	"github.com/tigawanna/crafted/apps/desktop/internal/store"
)

// batch collects one tool call's writes. Every row is checked as it is added
// (schema, owned fields); references are checked at commit, once every row
// of the batch is known, and the whole batch is one store.Apply: one
// transaction, so either every event lands or none does.
type batch struct {
	// ctx is the tool call's context: it carries the recorder (activity.go).
	// Go advises against keeping a context in a struct because structs tend to
	// outlive the call; a batch is made and dropped inside one.
	ctx   context.Context
	store *store.Service
	v     *validator
	now   int64
	ops   []store.Op
	// rows are the final rows of this batch by collection and key, so later
	// ops and the reference check see rows that aren't in the database yet.
	rows    map[string]map[string]map[string]any
	deleted map[string]map[string]bool
	// texts and newResume describe the change to the window (activity.go).
	texts     []string
	newResume bool
}

func newBatch(ctx context.Context, st *store.Service, v *validator) *batch {
	return &batch{
		ctx: ctx, store: st, v: v, now: time.Now().UnixMilli(),
		rows: map[string]map[string]map[string]any{}, deleted: map[string]map[string]bool{},
	}
}

// lookup returns a row as this batch leaves it: nil when missing or deleted.
func (b *batch) lookup(collection, key string) (map[string]any, error) {
	if b.deleted[collection][key] {
		return nil, nil
	}
	if row, ok := b.rows[collection][key]; ok {
		return row, nil
	}
	row, err := b.store.Get(collection, key)
	if err != nil || row == nil {
		return nil, err
	}
	// es.Payload is a named map type; converting gives a plain map to copy.
	return maps.Clone(map[string]any(row)), nil
}

func (b *batch) remember(collection, key string, row map[string]any) {
	if b.rows[collection] == nil {
		b.rows[collection] = map[string]map[string]any{}
	}
	b.rows[collection][key] = row
}

// insert adds a new row from an agent's fields. id may be given (a UUID not
// in use) so later ops in the batch can point at the row; otherwise Go
// generates a UUIDv7, as the page does.
func (b *batch) insert(collection string, fields map[string]any) (string, error) {
	if err := b.precheck(collection, fields); err != nil {
		return "", err
	}
	row := maps.Clone(fields)
	id, _ := row["id"].(string)
	if id == "" {
		id = uuid.Must(uuid.NewV7()).String()
	} else if _, err := uuid.Parse(id); err != nil {
		return "", fmt.Errorf("insert %s: id %q is not a UUID; leave it out to have one generated", collection, id)
	} else if existing, err := b.lookup(collection, id); err != nil || existing != nil {
		return "", fmt.Errorf("insert %s: id %s is already in use", collection, id)
	}
	row["id"] = id
	row["createdAt"], row["updatedAt"] = b.now, b.now
	if b.v.hasField(collection, "userId") {
		// Desktop rows start without an owner; sync stamps the signed-in user.
		// Collections whose schema requires a string get "" (the page does
		// the same while signed out).
		row["userId"] = b.ownerPlaceholder(collection)
	}
	if b.v.hasField(collection, "embeddingModel") {
		row["embeddingModel"] = nil
	}
	if b.v.hasField(collection, "searchableText") {
		row["searchableText"] = searchableText(collection, row)
	}
	if err := b.v.check(collection, row); err != nil {
		return "", fmt.Errorf("insert %w", err)
	}
	b.remember(collection, id, row)
	b.noteTexts(collection, nil, row)
	b.ops = append(b.ops, store.Op{Type: store.OpInsert, Collection: collection, Key: id, Row: row})
	return id, nil
}

// update merges an agent's patch into a row and validates the result whole.
func (b *batch) update(collection, key string, patch map[string]any) error {
	if err := b.precheck(collection, patch); err != nil {
		return err
	}
	if _, ok := patch["id"]; ok {
		return fmt.Errorf("update %s/%s: id can't change", collection, key)
	}
	existing, err := b.lookup(collection, key)
	if err != nil {
		return err
	}
	if existing == nil {
		return fmt.Errorf("update %s: no row %s", collection, key)
	}
	merged := maps.Clone(existing)
	maps.Copy(merged, patch)
	changes := maps.Clone(patch)
	changes["updatedAt"] = b.now
	if b.v.hasField(collection, "searchableText") {
		changes["searchableText"] = searchableText(collection, merged)
	}
	maps.Copy(merged, changes)
	if err := b.v.check(collection, merged); err != nil {
		return fmt.Errorf("update %w", err)
	}
	b.remember(collection, key, merged)
	b.noteTexts(collection, existing, merged)
	b.ops = append(b.ops, store.Op{Type: store.OpUpdate, Collection: collection, Key: key, Row: changes})
	return nil
}

func (b *batch) remove(collection, key string) error {
	if err := writable(collection); err != nil {
		return err
	}
	existing, err := b.lookup(collection, key)
	if err != nil {
		return err
	}
	if existing == nil {
		return fmt.Errorf("delete %s: no row %s", collection, key)
	}
	if b.deleted[collection] == nil {
		b.deleted[collection] = map[string]bool{}
	}
	b.deleted[collection][key] = true
	delete(b.rows[collection], key) // the builtin delete removes a map key
	b.ops = append(b.ops, store.Op{Type: store.OpDelete, Collection: collection, Key: key})
	return nil
}

func (b *batch) precheck(collection string, fields map[string]any) error {
	if !b.v.known(collection) {
		return fmt.Errorf("unknown collection %q", collection)
	}
	if err := writable(collection); err != nil {
		return err
	}
	if err := rejectOwned(fields); err != nil {
		return fmt.Errorf("%s: %w", collection, err)
	}
	return b.v.rejectUnknown(collection, fields)
}

func (b *batch) ownerPlaceholder(collection string) any {
	for _, field := range b.v.required[collection] {
		if field == "userId" {
			return ""
		}
	}
	return nil
}

// commit checks every reference of the batch's rows, then writes them all.
func (b *batch) commit() error {
	if len(b.ops) == 0 {
		return fmt.Errorf("nothing to write")
	}
	for collection, rows := range b.rows {
		for key, row := range rows {
			if err := b.checkRefs(collection, key, row); err != nil {
				return err
			}
		}
	}
	if err := b.store.Apply(b.ops); err != nil {
		return err
	}
	b.record()
	return nil
}
