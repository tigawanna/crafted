// Package publicresumes keeps the résumés people chose to share by link.
//
// A shared résumé is a snapshot the web app sends when its owner presses
// Publish. It does not follow later edits, and is not part of sync.
package publicresumes

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
)

// cols shortens the generated column names, which every query here uses.
var cols = models.PublicResumeCols

// Store reads and writes shared résumés.
type Store struct {
	DB *dbx.DB
}

// Resume is one shared résumé. It leaves out who owns it: the public link
// returns this too.
type Resume struct {
	ID             string          `json:"id"`
	SourceResumeID string          `json:"sourceResumeId"`
	Title          string          `json:"title"`
	Document       models.JSONText `json:"document"`
	PublishedAt    time.Time       `json:"publishedAt"`
	UpdatedAt      time.Time       `json:"updatedAt"`
}

// Draft is what the web app sends to publish.
type Draft struct {
	SourceResumeID string `json:"sourceResumeId"`
	Title          string `json:"title"`
	// json.RawMessage keeps this part of the body as raw bytes, for the schema
	// check in document.go to parse.
	Document json.RawMessage `json:"document"`
}

func fromRow(row models.PublicResume) Resume {
	return Resume{
		ID: row.ID, SourceResumeID: row.SourceResumeID, Title: row.Title, Document: row.Document,
		PublishedAt: row.CreatedAt, UpdatedAt: row.UpdatedAt,
	}
}

func missing() error { return problem.NotFound("Public résumé not found") }

// ByID finds a shared résumé by the id in its link.
func (s Store) ByID(ctx context.Context, id string) (Resume, error) {
	return s.one(ctx, dbx.HashExp{cols.ID: id})
}

// Mine finds the user's own shared copy of one of their résumés.
func (s Store) Mine(ctx context.Context, userID, sourceID string) (Resume, error) {
	return s.one(ctx, dbx.HashExp{cols.UserID: userID, cols.SourceResumeID: sourceID})
}

func (s Store) one(ctx context.Context, where dbx.Expression) (Resume, error) {
	var row models.PublicResume
	err := s.DB.WithContext(ctx).Select().Where(where).One(&row)
	if errors.Is(err, sql.ErrNoRows) {
		return Resume{}, missing()
	}
	if err != nil {
		return Resume{}, fmt.Errorf("find public résumé: %w", err)
	}
	return fromRow(row), nil
}

// publishSQL inserts, or replaces the copy shared before, keeping its link.
// dbx's own Upsert cannot return the row.
var publishSQL = fmt.Sprintf(`
INSERT INTO %[1]s (%[2]s, %[3]s, %[4]s, %[5]s, %[6]s)
VALUES ({:id}, {:user}, {:source}, {:title}, {:document}::jsonb)
ON CONFLICT (%[3]s, %[4]s) DO UPDATE
SET %[5]s = excluded.%[5]s, %[6]s = excluded.%[6]s, %[7]s = now()
RETURNING *`,
	models.PublicResume{}.TableName(),
	cols.ID, cols.UserID, cols.SourceResumeID, cols.Title, cols.Document, cols.UpdatedAt)

// Publish shares a résumé, or updates the copy already shared.
func (s Store) Publish(ctx context.Context, userID string, draft Draft) (Resume, error) {
	document, err := cleanDocument(draft.Document)
	if err != nil {
		return Resume{}, err
	}
	var row models.PublicResume
	err = s.DB.WithContext(ctx).NewQuery(publishSQL).Bind(dbx.Params{
		"id": uuid.NewString(), "user": userID, "source": draft.SourceResumeID,
		"title": draft.Title, "document": string(document),
	}).One(&row)
	if err != nil {
		return Resume{}, fmt.Errorf("publish résumé: %w", err)
	}
	return fromRow(row), nil
}

// UnpublishMine removes the user's shared copy; false when there was none.
func (s Store) UnpublishMine(ctx context.Context, userID, sourceID string) (bool, error) {
	return s.remove(ctx, dbx.HashExp{cols.UserID: userID, cols.SourceResumeID: sourceID})
}

// Unpublish removes anyone's shared résumé. For admins.
func (s Store) Unpublish(ctx context.Context, id string) (bool, error) {
	return s.remove(ctx, dbx.HashExp{cols.ID: id})
}

func (s Store) remove(ctx context.Context, where dbx.Expression) (bool, error) {
	result, err := s.DB.WithContext(ctx).Delete(models.PublicResume{}.TableName(), where).Execute()
	if err != nil {
		return false, fmt.Errorf("unpublish résumé: %w", err)
	}
	count, err := result.RowsAffected()
	return count > 0, err
}

// Item is one row of the admin list: a Resume without its document.
type Item struct {
	ID             string    `json:"id" db:"id"`
	SourceResumeID string    `json:"sourceResumeId" db:"source_resume_id"`
	Title          string    `json:"title" db:"title"`
	Headline       string    `json:"headline" db:"headline"`
	PublishedAt    time.Time `json:"publishedAt" db:"created_at"`
	UpdatedAt      time.Time `json:"updatedAt" db:"updated_at"`
}

// Page is one page of the admin list.
type Page struct {
	Items []Item `json:"items"`
	Total int    `json:"total"`
}

// headline digs one field out of the stored document.
var headline = "COALESCE(" + cols.Document + " #>> '{header,headline}', '')"

func (s Store) items(ctx context.Context) *dbx.SelectQuery {
	return s.DB.WithContext(ctx).
		Select(cols.ID, cols.SourceResumeID, cols.Title, headline+" AS headline", cols.CreatedAt, cols.UpdatedAt).
		From(models.PublicResume{}.TableName())
}

// List pages through every shared résumé, newest change first.
func (s Store) List(ctx context.Context, keyword string, limit, offset int) (Page, error) {
	query := s.items(ctx)
	count := s.DB.WithContext(ctx).Select("COUNT(*)").From(models.PublicResume{}.TableName())
	if keyword = strings.TrimSpace(keyword); keyword != "" {
		// Concatenation runs in SQL, so the keyword stays a bound value.
		matches := dbx.NewExp(fmt.Sprintf(
			"concat_ws(' ', %s, %s, %s, %s) ILIKE '%%' || {:keyword} || '%%'",
			cols.Title, cols.SourceResumeID, cols.ID, headline), dbx.Params{"keyword": keyword})
		query, count = query.Where(matches), count.Where(matches)
	}
	page := Page{Items: []Item{}} // not nil: an empty page is [], never null
	if err := count.Row(&page.Total); err != nil {
		return Page{}, fmt.Errorf("count public résumés: %w", err)
	}
	err := query.OrderBy(cols.UpdatedAt + " DESC").Limit(int64(limit)).Offset(int64(offset)).All(&page.Items)
	if err != nil {
		return Page{}, fmt.Errorf("list public résumés: %w", err)
	}
	return page, nil
}

// Rename changes the title of a shared résumé. For admins.
func (s Store) Rename(ctx context.Context, id, title string) (Item, error) {
	_, err := s.DB.WithContext(ctx).Update(models.PublicResume{}.TableName(),
		dbx.Params{cols.Title: title, cols.UpdatedAt: time.Now()}, dbx.HashExp{cols.ID: id}).Execute()
	if err != nil {
		return Item{}, fmt.Errorf("rename public résumé: %w", err)
	}
	var item Item
	err = s.items(ctx).Where(dbx.HashExp{cols.ID: id}).One(&item)
	if errors.Is(err, sql.ErrNoRows) {
		return Item{}, missing()
	}
	if err != nil {
		return Item{}, fmt.Errorf("read renamed résumé: %w", err)
	}
	return item, nil
}
