package waitlist

import (
	"context"
	"database/sql"
	"encoding/csv"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/sync/internal/database"
	"github.com/tigawanna/crafted/apps/sync/internal/models"
	"github.com/tigawanna/crafted/apps/sync/internal/paging"
	"github.com/tigawanna/crafted/apps/sync/internal/problem"
)

// Entry is one row of the admin list, with the linked account's email.
type Entry struct {
	ID        string     `db:"id" json:"id"`
	Email     string     `db:"email" json:"email"`
	Name      *string    `db:"name" json:"name"`
	Status    string     `db:"status" json:"status"`
	Source    string     `db:"source" json:"source"`
	Notes     *string    `db:"notes" json:"notes"`
	UserID    *string    `db:"user_id" json:"userId"`
	UserEmail *string    `db:"user_email" json:"userEmail"`
	ClaimedAt *time.Time `db:"claimed_at" json:"claimedAt"`
	ConsentAt time.Time  `db:"consent_at" json:"consentAt"`
	CreatedAt time.Time  `db:"created_at" json:"createdAt"`
}

// Filter narrows the admin list. Empty fields do not.
type Filter struct {
	Search string
	Status string
	// HasAccount is "true", "false" or "".
	HasAccount string
}

func (f Filter) where() dbx.Expression {
	conditions := []dbx.Expression{}
	if f.Search != "" {
		conditions = append(conditions, dbx.Or(
			database.Contains("w."+cols.Email, f.Search), database.Contains("w."+cols.Name, f.Search)))
	}
	if f.Status != "" {
		conditions = append(conditions, dbx.HashExp{"w." + cols.Status: f.Status})
	}
	switch f.HasAccount {
	case "true":
		conditions = append(conditions, dbx.NewExp("w."+cols.UserID+" IS NOT NULL"))
	case "false":
		conditions = append(conditions, dbx.NewExp("w."+cols.UserID+" IS NULL"))
	}
	return dbx.And(conditions...)
}

// Page is one page of the admin list.
type Page struct {
	Items      []Entry     `json:"items"`
	Pagination paging.Info `json:"pagination"`
}

func (s Service) entries(ctx context.Context) *dbx.SelectQuery {
	columns := make([]string, 0, 11)
	for _, name := range []string{
		cols.ID, cols.Email, cols.Name, cols.Status, cols.Source, cols.Notes, cols.UserID, cols.ClaimedAt, cols.ConsentAt, cols.CreatedAt,
	} {
		columns = append(columns, "w."+name)
	}
	return s.DB.WithContext(ctx).
		Select(append(columns, "u."+models.UserCols.Email+" AS user_email")...).
		From(models.WaitlistEntry{}.TableName()+" w").
		LeftJoin(models.User{}.TableName()+" u", dbx.NewExp("u."+models.UserCols.ID+" = w."+cols.UserID))
}

// List reads one page, newest first.
func (s Service) List(ctx context.Context, filter Filter, page paging.Request) (Page, error) {
	var total int
	err := s.DB.WithContext(ctx).Select("COUNT(*)").From(models.WaitlistEntry{}.TableName() + " w").
		Where(filter.where()).Row(&total)
	if err != nil {
		return Page{}, fmt.Errorf("count waitlist: %w", err)
	}
	result := Page{Items: []Entry{}, Pagination: page.Info(total)}
	err = s.entries(ctx).Where(filter.where()).OrderBy("w."+cols.CreatedAt+" DESC", "w."+cols.ID).
		Limit(page.Limit()).Offset(page.Offset()).All(&result.Items)
	if err != nil {
		return Page{}, fmt.Errorf("list waitlist: %w", err)
	}
	return result, nil
}

// Stats are the totals above the list.
type Stats struct {
	Joined  int `json:"joined"`
	Linked  int `json:"linked"`
	Removed int `json:"removed"`
}

// Stats counts all three in one pass over the table.
func (s Service) Stats(ctx context.Context) (Stats, error) {
	var stats Stats
	err := s.DB.WithContext(ctx).Select(
		"COUNT(*) FILTER (WHERE status = 'joined')",
		"COUNT(*) FILTER (WHERE status = 'joined' AND user_id IS NOT NULL)",
		"COUNT(*) FILTER (WHERE status = 'removed')",
	).From(models.WaitlistEntry{}.TableName()).Row(&stats.Joined, &stats.Linked, &stats.Removed)
	if err != nil {
		return Stats{}, fmt.Errorf("count waitlist: %w", err)
	}
	return stats, nil
}

// Export writes the whole list as CSV, oldest first.
func (s Service) Export(ctx context.Context, out io.Writer) error {
	var entries []Entry
	if err := s.entries(ctx).OrderBy("w." + cols.CreatedAt).All(&entries); err != nil {
		return fmt.Errorf("export waitlist: %w", err)
	}
	// The error of each Write is kept inside the writer; Error returns it.
	writer := csv.NewWriter(out)
	writer.Write([]string{"email", "name", "status", "source", "userId", "userEmail", "consentAt", "createdAt"})
	for _, entry := range entries {
		writer.Write([]string{
			safeCell(entry.Email), safeCell(orEmpty(entry.Name)), entry.Status, entry.Source,
			orEmpty(entry.UserID), safeCell(orEmpty(entry.UserEmail)),
			entry.ConsentAt.Format(time.RFC3339), entry.CreatedAt.Format(time.RFC3339),
		})
	}
	writer.Flush()
	return writer.Error()
}

// safeCell stops a spreadsheet from running text a stranger typed into the
// public form: a cell that starts with one of these is read as a formula.
func safeCell(text string) string {
	if text != "" && strings.ContainsRune("=+-@\t\r", rune(text[0])) {
		return "'" + text
	}
	return text
}

func orEmpty(text *string) string {
	if text == nil {
		return ""
	}
	return *text
}

// Change is what an admin may edit. Leaving a field out keeps it, and null
// clears it. Go cannot tell those two apart in a pointer, so the raw JSON is
// kept: nil when absent, the text "null" when null.
type Change struct {
	Status *string         `json:"status"`
	UserID json.RawMessage `json:"userId"`
	Notes  json.RawMessage `json:"notes"`
}

func (c Change) params() (dbx.Params, error) {
	params := dbx.Params{cols.UpdatedAt: time.Now()}
	if c.Status != nil {
		if *c.Status != "joined" && *c.Status != "removed" {
			return nil, problem.BadRequest("status must be joined or removed")
		}
		params[cols.Status] = *c.Status
	}
	for column, raw := range map[string]json.RawMessage{cols.UserID: c.UserID, cols.Notes: c.Notes} {
		if raw == nil {
			continue
		}
		var value *string
		if err := json.Unmarshal(raw, &value); err != nil {
			return nil, problem.BadRequest(column + " must be text or null")
		}
		if value != nil && utf8.RuneCountInString(*value) > 2000 {
			return nil, problem.BadRequest(column + " is too long")
		}
		params[column] = value
	}
	return params, nil
}

// Update edits one entry. Linking an account does not give it premium: its
// owner still claims the place.
func (s Service) Update(ctx context.Context, id string, change Change) (models.WaitlistEntry, error) {
	var entry models.WaitlistEntry
	params, err := change.params()
	if err != nil {
		return entry, err
	}
	db := s.DB.WithContext(ctx)
	_, err = db.Update(models.WaitlistEntry{}.TableName(), params, dbx.HashExp{cols.ID: id}).Execute()
	if database.IsMissingReference(err) {
		return entry, problem.NotFound("User not found")
	}
	if err != nil {
		return entry, fmt.Errorf("update waitlist entry: %w", err)
	}
	err = db.Select().Where(dbx.HashExp{cols.ID: id}).One(&entry)
	if errors.Is(err, sql.ErrNoRows) {
		return entry, problem.NotFound("Waitlist entry not found")
	}
	return entry, err
}
