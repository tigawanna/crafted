package store

import (
	"context"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
	"github.com/tigawanna/locally-first/packages/event-sourced-go/mocksync"
)

func TestResumesThatFit(t *testing.T) {
	letter := func(id, key string, at int64) es.DeadLetterEntry {
		return es.DeadLetterEntry{EventID: id, Key: key, Timestamp: at}
	}
	refused := []es.DeadLetterEntry{letter("b1", "b", 2), letter("a2", "a", 3), letter("a1", "a", 1)}
	for _, test := range []struct {
		name  string
		usage ResumeUsage
		want  string
	}{
		{"full", ResumeUsage{Used: 20, Limit: 20}, ""},
		{"over after a downgrade", ResumeUsage{Used: 30, Limit: 20}, ""},
		{"one credit covers a resume and its edits", ResumeUsage{Used: 19, Limit: 20}, "a1 a2"},
		{"upgraded", ResumeUsage{Used: 20, Limit: 40}, "a1 b1 a2"},
	} {
		var got []string
		for _, entry := range resumesThatFit(refused, test.usage) {
			got = append(got, entry.EventID)
		}
		if strings.Join(got, " ") != test.want {
			t.Errorf("%s: got %v, want %q", test.name, got, test.want)
		}
	}
}

func TestRefusedResumeIsSentAgainAfterAnUpgrade(t *testing.T) {
	// The maintenance goroutine reads limit while the test changes it, so it is
	// an atomic: a plain int shared like that would be a data race.
	var limit atomic.Int32
	limit.Store(1)
	permanent := false
	backend := mocksync.New(mocksync.WithRejectPush(func(event es.OutboundEvent, _ int) *es.PushFailure {
		if limit.Load() > 1 || event.Key != "second" {
			return nil
		}
		return &es.PushFailure{EventID: event.EventID, Message: "Résumé limit reached (1).", Code: codeResumeLimit, Retryable: &permanent}
	}))
	service := NewService(filepath.Join(t.TempDir(), "limit.db"), backend, nil)
	SetSyncGate(service, func() bool { return true })
	SetSyncAccess(service, &AccessCheck{fetch: func(context.Context) (SyncAccess, error) {
		return SyncAccess{Checked: true, Allowed: true, Resumes: &ResumeUsage{Used: 1, Limit: int(limit.Load())}}, nil
	}})
	if err := service.Open(specs); err != nil {
		t.Fatal(err)
	}
	defer service.ServiceShutdown()

	writeSkills(t, service, "first", "second")
	_, _ = service.SyncNow() // reports the refusal
	parked := func() int {
		t.Helper()
		service.background.Wait() // let the after-sync maintenance finish
		letters, err := service.DeadLetters()
		if err != nil {
			t.Fatal(err)
		}
		return len(letters)
	}
	if got := parked(); got != 1 {
		t.Fatalf("parked = %d, want the refused one", got)
	}
	if row, err := service.Get("resumeSkill", "second"); err != nil || row == nil {
		t.Fatalf("the refused row left the device: %v %v", row, err)
	}
	if usage := service.SyncSchedule().Resumes; usage == nil || usage.Limit != 1 {
		t.Fatalf("the balance is not shown: %+v", usage)
	}
	_, _ = service.SyncNow()
	if got := parked(); got != 1 {
		t.Fatal("sent again with no free credit")
	}
	limit.Store(2)
	_, _ = service.SyncNow()
	if got := parked(); got != 0 {
		t.Fatalf("parked = %d after the upgrade, want 0", got)
	}
}
