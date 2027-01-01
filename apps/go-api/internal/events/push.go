package events

import (
	"context"
	"fmt"
	"log/slog"
	"slices"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/database"
	"github.com/tigawanna/crafted/apps/go-api/internal/resumes"
)

// Confirmed tells the device an event is stored, and where in the log.
type Confirmed struct {
	EventID   string `json:"eventId" db:"event_id"`
	GlobalSeq int64  `json:"globalSeq" db:"global_seq"`
}

// Failure tells the device why an event was not stored. Retryable decides what
// happens next on the device: true makes it stop and send the same event again,
// holding back everything queued behind it; false sets the event aside and
// carries on with the rest.
type Failure struct {
	EventID   string `json:"eventId"`
	Message   string `json:"message"`
	Code      string `json:"code"`
	Retryable bool   `json:"retryable"`
}

// PushResult is the response body of a push.
type PushResult struct {
	Confirmed []Confirmed `json:"confirmed"`
	Failed    []Failure   `json:"failed,omitempty"`
}

// CodeResumeLimit is the failure clients show as "upgrade for more résumés".
const CodeResumeLimit = "RESUME_LIMIT"

func resumeLimitFailure(eventID string, limit int) Failure {
	return Failure{
		EventID: eventID,
		Message: fmt.Sprintf("Résumé limit reached (%d). Upgrade for more résumés.", limit),
		Code:    CodeResumeLimit,
	}
}

// Log reads and writes the event log.
type Log struct {
	DB *dbx.DB
}

// Push stores a batch for one user. limit is how many résumés they may hold.
func (l Log) Push(ctx context.Context, userID string, limit int, batch []Event) (PushResult, error) {
	// Not nil: a nil slice would be written as null, and clients expect a list.
	result := PushResult{Confirmed: []Confirmed{}}
	accepted := make([]Event, 0, len(batch))
	for _, event := range batch {
		switch {
		case slices.Contains(localOnly, event.CollectionID):
			result.Confirmed = append(result.Confirmed, Confirmed{EventID: event.EventID})
		case event.CollectionID == resetCollection:
			result.Failed = append(result.Failed, Failure{EventID: event.EventID, Code: "RESERVED_COLLECTION", Message: "This collection is reserved"})
		case !synced[event.CollectionID]: // a missing key reads as false
			result.Failed = append(result.Failed, Failure{EventID: event.EventID, Code: "UNKNOWN_COLLECTION", Message: "Unknown sync collection"})
		default:
			accepted = append(accepted, event)
		}
	}
	if len(accepted) == 0 {
		return result, nil
	}

	stored, err := l.store(ctx, userID, limit, accepted)
	if database.IsRejected(err) {
		// One transaction is fastest, but one bad event fails all of it.
		slog.WarnContext(ctx, "push batch rejected, looking for the bad edit", "error", err)
		stored, err = l.storeAround(ctx, userID, limit, groupByTx(accepted), err)
	}
	if err != nil {
		return PushResult{}, fmt.Errorf("push: %w", err)
	}
	result.Confirmed = append(result.Confirmed, stored.Confirmed...)
	result.Failed = append(result.Failed, stored.Failed...)
	return result, nil
}

// storeAround stores everything except the edits the database refuses. groups
// (events sharing a txId, which succeed or fail together) were just refused as
// a whole, with the error cause.
//
// It halves them and tries each half, and the same again for a half that is
// refused. One bad edit in 1000 is found in about 20 transactions, where
// trying each on its own would take 1000.
func (l Log) storeAround(ctx context.Context, userID string, limit int, groups [][]Event, cause error) (PushResult, error) {
	var result PushResult
	if len(groups) == 1 {
		slog.ErrorContext(ctx, "push edit rejected", "tx", groups[0][0].TxID, "error", cause)
		for _, event := range groups[0] {
			result.Failed = append(result.Failed, rejected(event.EventID, cause))
		}
		return result, nil
	}
	middle := len(groups) / 2
	for _, half := range [][][]Event{groups[:middle], groups[middle:]} {
		stored, err := l.store(ctx, userID, limit, slices.Concat(half...))
		if database.IsRejected(err) {
			stored, err = l.storeAround(ctx, userID, limit, half, err)
		}
		if err != nil {
			return PushResult{}, err // the database went away: the device retries the batch
		}
		result.Confirmed = append(result.Confirmed, stored.Confirmed...)
		result.Failed = append(result.Failed, stored.Failed...)
	}
	return result, nil
}

func rejected(eventID string, err error) Failure {
	if database.IsBadData(err) {
		return Failure{EventID: eventID, Code: "INVALID_EVENT", Message: "This change contains data the server cannot store"}
	}
	return Failure{EventID: eventID, Code: "TX_FAILED", Message: "The event transaction failed", Retryable: true}
}

func groupByTx(batch []Event) [][]Event {
	var groups [][]Event
	index := map[string]int{} // txId -> position in groups, to keep batch order
	for _, event := range batch {
		at, seen := index[event.TxID]
		if !seen {
			at = len(groups)
			index[event.TxID] = at
			groups = append(groups, nil)
		}
		groups[at] = append(groups[at], event)
	}
	return groups
}

// store runs one transaction: lock, check credits, insert.
func (l Log) store(ctx context.Context, userID string, limit int, batch []Event) (PushResult, error) {
	var result PushResult
	err := l.DB.WithContext(ctx).TransactionalContext(ctx, nil, func(tx *dbx.Tx) error {
		if err := lockUser(tx, userID); err != nil {
			return err
		}
		allowed, refused, err := admit(tx, userID, limit, batch)
		if err != nil {
			return err
		}
		inserted, err := insert(tx, userID, allowed)
		if err != nil {
			return err
		}
		result, err = settle(tx, userID, limit, batch, inserted, refused)
		return err
	})
	return result, err
}

// admit splits the batch into events to insert and résumés over the limit,
// which it returns as a set of event ids.
func admit(tx *dbx.Tx, userID string, limit int, batch []Event) ([]Event, map[string]bool, error) {
	touchesResumes := slices.ContainsFunc(batch, func(event Event) bool {
		return event.CollectionID == resumes.Collection
	})
	if !touchesResumes {
		return batch, nil, nil // most pushes: no credit query at all
	}
	live, err := resumes.Live(tx, userID)
	if err != nil {
		return nil, nil, err
	}
	slots := resumes.NewSlots(live, limit)
	allowed := make([]Event, 0, len(batch))
	refused := map[string]bool{}
	for _, event := range batch {
		if event.CollectionID == resumes.Collection && !slots.Allow(event.Type, string(event.Key)) {
			refused[event.EventID] = true
			continue
		}
		allowed = append(allowed, event)
	}
	return allowed, refused, nil
}
