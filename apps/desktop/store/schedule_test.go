package store

import (
	"path/filepath"
	"testing"
)

func TestSyncScheduleReportsSlotsAndStaysInactiveWithoutAServer(t *testing.T) {
	// openTestService passes a nil transport: no server, so no slot loop.
	service := openTestService(t, filepath.Join(t.TempDir(), "local.db"))

	schedule := service.SyncSchedule()
	if schedule.SlotSeconds != 900 || schedule.JitterSeconds != 30 {
		t.Fatalf("slots = %ds + %ds jitter, want 900s + 30s", schedule.SlotSeconds, schedule.JitterSeconds)
	}
	if schedule.Active {
		t.Fatal("active without a transport")
	}
}

func TestSyncScheduleBeforeOpenIsInactive(t *testing.T) {
	service := NewService(filepath.Join(t.TempDir(), "local.db"), nil, nil)
	if service.SyncSchedule().Active {
		t.Fatal("active before Open")
	}
}
