// Package compaction shortens the event log. A device that joins late replays a
// user's whole log, so events that a newer one makes pointless are deleted once
// they are old enough.
//
// This is the only code on the server that deletes what users wrote. The rules
// live in this file, apart from the database, and are tested against the plans
// the TypeScript version made for the same logs (testdata/plans.json).
package compaction

import "strings"

// Event is what the rules look at. Payloads are never loaded.
type Event struct {
	Seq          int64  `db:"global_seq" json:"seq"`
	CollectionID string `db:"collection_id" json:"collectionId"`
	Key          string `db:"key" json:"key"`
	Type         string `db:"type" json:"type"`
	// At is when the server got the event, in milliseconds.
	At int64 `db:"at" json:"at"`
	// Snapshot means the event carries the complete row, so a device can start
	// from it. Older clients sent updates with only the changed fields.
	Snapshot bool `db:"snapshot" json:"snapshot"`
}

// pinned events are never removed: collections that start with __ are the
// app's own bookkeeping.
func (e Event) pinned() bool { return strings.HasPrefix(e.CollectionID, "__") }

// anchors reports whether the row can be rebuilt starting at this event: it
// either states the row in full or deletes it.
func (e Event) anchors() bool { return e.Type != "update" || e.Snapshot }

// row identifies the row an event changes. A struct of comparable fields can be
// a map key as it is.
type row struct{ collection, key string }

func (e Event) row() row { return row{e.CollectionID, e.Key} }

// Reasons counts why events were removed.
type Reasons struct {
	Superseded int `json:"superseded"`
	Deleted    int `json:"deleted"`
}

// plan chooses the events to delete, from events sorted by Seq.
//
// Of each row the latest event always stays. When that one states the row in
// full, everything older can go. When it is a partial update, the newest event
// that does state the row stays too, with every update after it, so that a
// replay still ends in the same row. Nothing newer than before is touched.
func plan(events []Event, before int64) (remove []int64, reasons Reasons) {
	latest, anchor := map[row]Event{}, map[row]Event{}
	for _, event := range events { // sorted, so later events overwrite earlier ones
		latest[event.row()] = event
		if event.anchors() {
			anchor[event.row()] = event
		}
	}
	for _, event := range events {
		last := latest[event.row()]
		if event.pinned() || event.At >= before {
			continue
		}
		// base is the oldest event this row still needs. A row without any
		// keeps everything: there is nothing to rebuild it from.
		base, found := anchor[event.row()]
		if last.anchors() {
			base, found = last, true
		}
		if !found || event.Seq >= base.Seq {
			continue
		}
		remove = append(remove, event.Seq)
		if last.Type == "delete" {
			reasons.Deleted++
		} else {
			reasons.Superseded++
		}
	}
	return remove, reasons
}

// unanchored returns the first event of every row that begins with a partial
// update and is never stated in full. The start of such a row is further back
// in the log than what was loaded.
func unanchored(events []Event) []Event {
	first, order, anchored := map[row]Event{}, []row{}, map[row]bool{}
	for _, event := range events {
		if _, seen := first[event.row()]; !seen {
			first[event.row()] = event
			order = append(order, event.row()) // a map forgets the order, this keeps it
		}
		if event.anchors() {
			anchored[event.row()] = true
		}
	}
	var missing []Event
	for _, key := range order {
		if !anchored[key] {
			missing = append(missing, first[key])
		}
	}
	return missing
}

// checkpoint is how far the next run may skip ahead: past every event that was
// old enough to judge, but not past a pinned one or a row whose start is
// missing, which need another look.
func checkpoint(events []Event, before, current int64) int64 {
	through := current
	barrier := int64(-1) // -1: none found
	stopBefore := func(event Event) {
		if barrier < 0 || event.Seq-1 < barrier {
			barrier = event.Seq - 1
		}
	}
	for _, event := range events {
		if event.At >= before {
			continue
		}
		if event.pinned() {
			stopBefore(event)
			continue
		}
		through = max(through, event.Seq)
	}
	for _, event := range unanchored(events) {
		stopBefore(event)
	}
	if barrier >= 0 {
		return min(through, barrier)
	}
	return through
}
