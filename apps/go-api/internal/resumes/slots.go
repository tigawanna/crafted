package resumes

// Slots tracks which résumés hold a credit while a batch is checked event by
// event. It is a plan in memory; nothing is stored until the batch is inserted.
type Slots struct {
	// held is used as a set: the empty struct value takes no memory.
	held  map[string]struct{}
	limit int
}

// NewSlots starts from the résumés the user holds now. That can be more than
// the limit, after moving to a smaller plan: all of them stay editable, and
// new ones are refused until the count drops below the limit.
func NewSlots(live []string, limit int) *Slots {
	held := make(map[string]struct{}, len(live))
	for _, key := range live {
		held[key] = struct{}{}
	}
	return &Slots{held: held, limit: limit}
}

// Allow applies one résumé event and reports whether it may be stored.
//
// Any write to a résumé that is not held needs a free credit, whatever the
// event calls itself. Trusting "update" to mean "already exists" would let a
// client add résumés past the limit by labelling them updates.
func (s *Slots) Allow(eventType, key string) bool {
	if eventType == "delete" {
		delete(s.held, key) // a no-op when the key is not there
		return true
	}
	if _, ok := s.held[key]; ok {
		return true
	}
	if len(s.held) >= s.limit {
		return false
	}
	s.held[key] = struct{}{}
	return true
}
