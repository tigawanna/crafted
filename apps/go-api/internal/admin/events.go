package admin

import (
	"context"
	"fmt"
	"strings"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/database"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
)

var event = models.SyncEventCols

// EventFilter narrows the event log. Empty fields do not.
type EventFilter struct {
	UserID       string
	CollectionID string
	Search       string
	Type         string
	Applied      string // "yes", "no" or ""
}

func (f EventFilter) where() dbx.Expression {
	conditions := []dbx.Expression{}
	for column, value := range map[string]string{
		event.UserID: f.UserID, event.CollectionID: f.CollectionID, event.Type: f.Type,
	} {
		if value != "" {
			conditions = append(conditions, dbx.HashExp{"e." + column: value})
		}
	}
	if f.Search != "" {
		conditions = append(conditions, dbx.Or(
			database.Contains("u."+models.UserCols.Email, f.Search),
			database.Contains("e."+event.CollectionID, f.Search),
			database.Contains("e."+event.Key, f.Search),
		))
	}
	switch f.Applied {
	case "yes":
		conditions = append(conditions, dbx.NewExp("e."+event.ProjectedAt+" IS NOT NULL AND e."+event.ProjectionFailedAt+" IS NULL"))
	case "no":
		conditions = append(conditions, dbx.NewExp("e."+event.ProjectedAt+" IS NULL"))
	}
	return dbx.And(conditions...)
}

// sortColumns are the names a caller may sort by. What they send is only ever
// looked up here, never put into the query.
var sortColumns = map[string]string{
	"seq": "e." + event.GlobalSeq, "when": "e." + event.ServerTimestamp, "user": "u." + models.UserCols.Email,
	"collection": "e." + event.CollectionID, "type": "e." + event.Type, "applied": "e." + event.ProjectedAt,
}

// EventOrder turns "when-desc" into ORDER BY terms; false for an unknown one.
func EventOrder(sort string) ([]string, bool) {
	name, direction, _ := strings.Cut(sort, "-")
	column, known := sortColumns[name]
	if !known || (direction != "asc" && direction != "desc") {
		return nil, false
	}
	direction = " " + strings.ToUpper(direction)
	return []string{column + direction, "e." + event.GlobalSeq + direction}, true
}

// Event is one row of the event log without its payload.
type Event struct {
	GlobalSeq          int64   `db:"global_seq" json:"globalSeq"`
	CollectionID       string  `db:"collection_id" json:"collectionId"`
	Type               string  `db:"type" json:"type"`
	Key                string  `db:"key" json:"key"`
	ClientID           string  `db:"client_id" json:"clientId"`
	ServerTimestamp    int64   `db:"server_ms" json:"serverTimestamp"`
	ProjectedAt        *int64  `db:"projected_ms" json:"projectedAt"`
	ProjectionAttempts int64   `db:"projection_attempts" json:"projectionAttempts"`
	ProjectionFailedAt *int64  `db:"failed_ms" json:"projectionFailedAt"`
	ProjectionError    *string `db:"projection_error" json:"projectionError"`
	UserID             string  `db:"user_id" json:"userId"`
	UserEmail          string  `db:"email" json:"userEmail"`
}

// EventPage is one page of the event log. Page counts from 0 here.
type EventPage struct {
	Total       int     `json:"total"`
	Unprojected int     `json:"unprojected"`
	Page        int     `json:"page"`
	PageSize    int     `json:"pageSize"`
	Events      []Event `json:"events"`
}

const waiting = "COUNT(*) FILTER (WHERE e.projected_at IS NULL)"

func (s Store) events(ctx context.Context, columns ...string) *dbx.SelectQuery {
	return s.DB.WithContext(ctx).Select(columns...).
		From(models.SyncEvent{}.TableName()+" e").
		InnerJoin(models.User{}.TableName()+" u", dbx.NewExp("u."+models.UserCols.ID+" = e."+event.UserID))
}

// Events reads one page. order comes from EventOrder.
func (s Store) Events(ctx context.Context, filter EventFilter, order []string, page, pageSize int) (EventPage, error) {
	result := EventPage{Page: page, PageSize: pageSize, Events: []Event{}}
	if err := s.events(ctx, "COUNT(*)", waiting).Where(filter.where()).Row(&result.Total, &result.Unprojected); err != nil {
		return EventPage{}, fmt.Errorf("count events: %w", err)
	}
	err := s.events(ctx,
		"e."+event.GlobalSeq, "e."+event.CollectionID, "e."+event.Type, "e."+event.Key, "e."+event.ClientID,
		millis("e."+event.ServerTimestamp)+" AS server_ms", millis("e."+event.ProjectedAt)+" AS projected_ms",
		"e."+event.ProjectionAttempts, millis("e."+event.ProjectionFailedAt)+" AS failed_ms", "e."+event.ProjectionError,
		"e."+event.UserID, "u."+models.UserCols.Email,
	).Where(filter.where()).OrderBy(order...).Limit(int64(pageSize)).Offset(int64(page) * int64(pageSize)).All(&result.Events)
	if err != nil {
		return EventPage{}, fmt.Errorf("list events: %w", err)
	}
	return result, nil
}

// CollectionCount is how many events one collection has.
type CollectionCount struct {
	CollectionID string `db:"collection_id" json:"collectionId"`
	Total        int64  `db:"total" json:"total"`
	Unprojected  int64  `db:"unprojected" json:"unprojected"`
}

// Collections counts events per collection, the largest first.
func (s Store) Collections(ctx context.Context, filter EventFilter) ([]CollectionCount, error) {
	counts := []CollectionCount{}
	err := s.events(ctx, "e."+event.CollectionID, "COUNT(*) AS total", waiting+" AS unprojected").
		Where(filter.where()).GroupBy("e." + event.CollectionID).OrderBy("total DESC").All(&counts)
	if err != nil {
		return nil, fmt.Errorf("count events by collection: %w", err)
	}
	return counts, nil
}

// UserCount is how many events one user has.
type UserCount struct {
	UserID      string `db:"user_id" json:"userId"`
	Name        string `db:"name" json:"name"`
	Email       string `db:"email" json:"email"`
	Events      int64  `db:"events" json:"events"`
	Unprojected int64  `db:"unprojected" json:"unprojected"`
	LastEventAt *int64 `db:"last_ms" json:"lastEventAt"`
}

// EventUsers counts events per user, the busiest first.
func (s Store) EventUsers(ctx context.Context) ([]UserCount, error) {
	counts := []UserCount{}
	err := s.events(ctx, "e."+event.UserID, "u."+models.UserCols.Name, "u."+models.UserCols.Email,
		"COUNT(*) AS events", waiting+" AS unprojected", millis("MAX(e."+event.ServerTimestamp+")")+" AS last_ms",
	).GroupBy("e."+event.UserID, "u."+models.UserCols.Name, "u."+models.UserCols.Email).OrderBy("events DESC").All(&counts)
	if err != nil {
		return nil, fmt.Errorf("count events by user: %w", err)
	}
	return counts, nil
}
