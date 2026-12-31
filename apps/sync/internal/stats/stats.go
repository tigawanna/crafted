// Package stats answers the admin dashboard's totals.
package stats

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/sync/internal/models"
)

// Stats has the same fields as AdminStatsDto in apps/nest, because the web app
// reads it through the client generated from Nest's OpenAPI document.
type Stats struct {
	Users             int64  `json:"users"`
	Admins            int64  `json:"admins"`
	Resumes           int64  `json:"resumes"`
	PublicResumes     int64  `json:"publicResumes"`
	Jobs              int64  `json:"jobs"`
	Events            int64  `json:"events"`
	UnprojectedEvents int64  `json:"unprojectedEvents"`
	EventsLast24h     int64  `json:"eventsLast24h"`
	ActiveSessions    int64  `json:"activeSessions"` // always 0: Firebase holds the sessions
	LastProjectedSeq  *int64 `json:"lastProjectedSeq"`
}

// adminRole matches "admin" in the comma-separated role column.
const adminRole = `'admin' = ANY(string_to_array(replace(role, ' ', ''), ','))`

// Read runs the counts. FILTER counts several things in one pass over a table.
func Read(ctx context.Context, database *dbx.DB) (Stats, error) {
	db := database.WithContext(ctx)
	event := models.SyncEventCols
	var stats Stats

	// Row scans one row into the pointers, in column order.
	if err := db.Select("COUNT(*)", "COUNT(*) FILTER (WHERE "+adminRole+")").
		From(models.User{}.TableName()).
		Row(&stats.Users, &stats.Admins); err != nil {
		return Stats{}, fmt.Errorf("count users: %w", err)
	}
	if err := db.Select(
		"COUNT(*)",
		"COUNT(*) FILTER (WHERE "+event.ProjectedAt+" IS NULL)",
		"COUNT(*) FILTER (WHERE "+event.ServerTimestamp+" > now() - interval '24 hours')",
	).
		From(models.SyncEvent{}.TableName()).
		Row(&stats.Events, &stats.UnprojectedEvents, &stats.EventsLast24h); err != nil {
		return Stats{}, fmt.Errorf("count events: %w", err)
	}
	counts := []struct {
		table string
		into  *int64
	}{
		{models.ResumeTable, &stats.Resumes},
		{models.PublicResumeTable, &stats.PublicResumes},
		{models.JobTable, &stats.Jobs},
	}
	for _, count := range counts {
		if err := db.Select("COUNT(*)").From(count.table).Row(count.into); err != nil {
			return Stats{}, fmt.Errorf("count %s: %w", count.table, err)
		}
	}
	err := db.Select(models.SyncBackendCols.LastProjectedSeq).
		From(models.SyncBackend{}.TableName()).
		Limit(1).
		Row(&stats.LastProjectedSeq)
	// No row yet on a new database: the field stays nil and is sent as null.
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return Stats{}, fmt.Errorf("read projection position: %w", err)
	}
	return stats, nil
}
