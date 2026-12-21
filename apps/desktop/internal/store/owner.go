package store

import es "github.com/tigawanna/locally-first/packages/event-sourced-go"

// Desktop rows are written before anyone signs in, so they carry no owner:
// `userId` is null, or "" where the row schema needs a string (`resume`), and
// the headless MCP tools write the same. Sync only runs while signed in, so
// the push is the first moment the owner is known. Right before events leave,
// stampOwners fills that empty `userId` with the signed-in user's id. The web
// app stamps rows with the same value (the Firebase uid), so rows from either
// app look alike on every device. Nest never trusts it: the server takes the
// owner of `sync_event` rows from the verified token, not the payload.
//
// The local rows keep their empty owner. This device never re-applies its
// own echoed events, and nothing on the device filters rows by owner, so
// rewriting them would only add events for no visible change.

// ownerField is the payload key every owned collection uses.
const ownerField = "userId"

// SetOwnerSource gives the store the signed-in user's id for owner stamping.
// owner must return "" when signed out. Like SetIDTokenSource it is a
// package-level function, not a method: Wails binds every exported method of
// a registered service to JavaScript, and only main.go should call this.
func SetOwnerSource(s *Service, owner func() string) {
	if s.target != nil {
		s.target.owner = owner
	}
}

// stampOwners returns events with an empty owner filled in. It never changes
// the slice or maps it was given: the engine still holds them (to mark them
// confirmed), so the stamped copy exists only on the wire.
func (t *targetTransport) stampOwners(events []es.OutboundEvent) []es.OutboundEvent {
	if t.owner == nil {
		return events
	}
	owner := t.owner()
	if owner == "" {
		return events // signed out: send as is, the server refuses anyway
	}
	var out []es.OutboundEvent // nil until the first event needs a stamp
	for i, event := range events {
		if !needsOwner(event.Payload) {
			continue
		}
		if out == nil {
			// Copy-on-write: copy the slice once, on the first change. The
			// built-in copy() copies the event structs, but a map inside a
			// struct is a reference, so the payload is copied separately below.
			out = make([]es.OutboundEvent, len(events))
			copy(out, events)
		}
		payload := make(es.Payload, len(event.Payload)+1)
		for key, value := range event.Payload {
			payload[key] = value
		}
		payload[ownerField] = owner
		out[i].Payload = payload
	}
	if out == nil {
		return events
	}
	return out
}

// needsOwner reports whether payload has an owner field that is empty. A
// payload without the field belongs to a collection with no owner column, so
// it is left alone rather than given a field its table doesn't have.
func needsOwner(payload es.Payload) bool {
	// The "comma ok" lookup tells a missing key apart from a key set to nil.
	value, ok := payload[ownerField]
	if !ok {
		return false
	}
	switch v := value.(type) { // a type switch: v has the matched type in each case
	case nil:
		return true
	case string:
		return v == ""
	default:
		return false
	}
}
