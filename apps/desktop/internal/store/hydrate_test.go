package store

import (
	"encoding/json"
	"os"
	"sort"
	"testing"
	"time"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// TestHydrateRealDatabase times the frontend's startup load (every collection,
// unfiltered) on a copy of a real database. Opt-in:
//
//	STORE_HYDRATE_DB=/path/to/copy/local.db go test -run Hydrate -v ./store
func TestHydrateRealDatabase(t *testing.T) {
	path := os.Getenv("STORE_HYDRATE_DB")
	if path == "" {
		t.Skip("set STORE_HYDRATE_DB to a copy of a local.db")
	}
	ids := []string{
		"resume", "resumeExperience", "resumeExperienceBullet", "resumeEducation", "resumeEducationBullet",
		"resumeSkillGroup", "resumeSkill", "resumeContact", "resumeProject", "resumeSummary", "resumeNote",
		"resumeLink", "resumeLanguage", "resumeCertification", "resumeVolunteer", "resumeTalk",
		"resumeAiChat", "resumeAiConversation", "resumeAiMessage", "savedProject", "job", "coverLetter",
		"applicationAnswer", "assistantSkill", "settings",
	}
	local := map[string]bool{"resumeAiChat": true, "resumeAiConversation": true, "resumeAiMessage": true, "settings": true}
	specs := make([]CollectionSpec, 0, len(ids))
	for _, id := range ids {
		specs = append(specs, CollectionSpec{ID: id, LocalOnly: local[id]})
	}

	start := time.Now()
	service := NewService(path, nil, nil)
	if err := service.Open(specs); err != nil {
		t.Fatal(err)
	}
	defer service.ServiceShutdown()
	opened := time.Since(start)

	type stat struct {
		id    string
		rows  int
		bytes int
		took  time.Duration
	}
	var stats []stat
	loadStart := time.Now()
	totalRows, totalBytes := 0, 0
	for _, id := range ids {
		began := time.Now()
		rows, err := service.Query(id, es.Query{})
		if err != nil {
			t.Fatal(err)
		}
		took := time.Since(began)
		// Size of what crosses the Wails binding as JSON.
		encoded, _ := json.Marshal(rows)
		stats = append(stats, stat{id, len(rows), len(encoded), took})
		totalRows += len(rows)
		totalBytes += len(encoded)
	}
	loaded := time.Since(loadStart)

	sort.Slice(stats, func(i, j int) bool { return stats[i].took > stats[j].took })
	for _, s := range stats[:min(6, len(stats))] {
		t.Logf("%-24s %5d rows %8d bytes %8s", s.id, s.rows, s.bytes, s.took.Round(time.Microsecond))
	}
	t.Logf("open %s; load %d rows (%d KiB JSON) in %s", opened.Round(time.Millisecond), totalRows, totalBytes/1024, loaded.Round(time.Millisecond))
}
