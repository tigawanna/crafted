package store

import (
	"cmp"
	"context"
	"slices"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// codeResumeLimit is the failure code the sync server uses for a résumé over
// the plan's limit (CodeResumeLimit in apps/go-api). The engine parks the event
// in the dead letter; the résumé itself stays on this device.
const codeResumeLimit = "RESUME_LIMIT"

// retryRefusedResumes sends parked résumés again once the plan has room: after
// an upgrade, or after deleting another résumé. The server is only asked when
// something is parked, so for nearly everyone this is one local query.
func (s *Service) retryRefusedResumes(ctx context.Context, db *opened) error {
	letters, err := db.engine.DeadLetters(ctx)
	if err != nil {
		return err
	}
	refused := refusedResumes(letters)
	check := s.usesAccessCheck()
	if len(refused) == 0 || check == nil {
		return nil
	}
	check.reset() // the cached balance may predate the sync that just ran
	access, err := check.check(ctx)
	if err != nil || access.Resumes == nil {
		return err
	}
	// One at a time: a later edit must follow the event that created the résumé.
	for _, letter := range resumesThatFit(refused, *access.Resumes) {
		if _, err := db.engine.RetryDeadLetter(ctx, letter.EventID); err != nil {
			return err
		}
	}
	return nil
}

func refusedResumes(letters []es.DeadLetterEntry) []es.DeadLetterEntry {
	var refused []es.DeadLetterEntry
	for _, letter := range letters {
		if letter.Code != nil && *letter.Code == codeResumeLimit {
			refused = append(refused, letter)
		}
	}
	return refused
}

// resumesThatFit picks the events of the oldest résumés that fit in the free
// credits. One résumé can have several events (created, then edited); they
// share a credit. The web app follows the same rule (sync/resume-limit.ts).
func resumesThatFit(refused []es.DeadLetterEntry, usage ResumeUsage) []es.DeadLetterEntry {
	ordered := slices.Clone(refused) // sort a copy, not the caller's slice
	slices.SortStableFunc(ordered, func(a, b es.DeadLetterEntry) int {
		return cmp.Compare(a.Timestamp, b.Timestamp)
	})
	free := usage.Limit - usage.Used
	chosen := map[string]bool{} // résumé keys that already have a credit
	var fit []es.DeadLetterEntry
	for _, letter := range ordered {
		key := es.KeyString(letter.Key)
		if !chosen[key] {
			if free <= 0 {
				continue
			}
			free--
			chosen[key] = true
		}
		fit = append(fit, letter)
	}
	return fit
}
