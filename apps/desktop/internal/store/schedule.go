package store

import (
	"context"
	"time"
)

// SyncSchedule tells the frontend when background sync runs, so the events
// page can count down to the next slot. The slot times themselves are not
// sent: they are multiples of SlotSeconds since the Unix epoch, the same rule
// the engine uses, so the page can work out every future slot by itself and
// needs no refetch when one passes.
type SyncSchedule struct {
	SlotSeconds   int  `json:"slotSeconds"`   // 900: runs at :00, :15, :30, :45 UTC
	JitterSeconds int  `json:"jitterSeconds"` // each run starts up to this long after its slot
	Active        bool `json:"active"`        // false: no slot run will happen (signed out, sync off, no server, refused)
	// Paused says why the server refused sync at the last check ("" when it
	// didn't). Read from the cached answer: this poll never asks the server.
	Paused string `json:"paused"`
	// Resumes is the credit balance from the same cached answer (nil before
	// the first check).
	Resumes *ResumeUsage `json:"resumes"`
}

// SyncSchedule is an exported method on a registered Wails service, so Wails
// generates a TypeScript function for it in frontend/bindings. It returns no
// error on purpose: "the database isn't open yet" is just "not active".
func (s *Service) SyncSchedule() SyncSchedule {
	schedule := SyncSchedule{
		// Dividing two Durations gives a plain number (here 900), not a Duration.
		SlotSeconds:   int(syncSlot / time.Second),
		JitterSeconds: int(syncJitter / time.Second),
	}
	db, err := s.current()
	// db.auto is nil when there is no transport, so the slot loop never started.
	if err != nil || db.auto == nil || !s.gateOpen() {
		return schedule
	}
	// The user's managed-sync switch: with it off, a slot wakes up but sends nothing.
	enabled, err := db.engine.SyncEnabled(context.Background())
	schedule.Active = err == nil && enabled
	if check := s.usesAccessCheck(); check != nil && schedule.Active {
		access := check.snapshot()
		schedule.Resumes = access.Resumes
		if access.Checked && !access.Allowed {
			schedule.Active = false
			schedule.Paused = access.Message
		}
	}
	return schedule
}
