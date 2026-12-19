package embeddings

// Settings returns the user's current EmbeddingSettings. Load gives back
// the pointer stored last; the struct behind it is never modified (a change
// stores a new one), so returning a copy of it is race-free.
func (ix *Indexer) Settings() EmbeddingSettings { return *ix.settings.Load() }

// Enabled reports whether background embedding is on.
func (ix *Indexer) Enabled() bool { return ix.Settings().Enabled }

// CoolDown reports whether background passes rest between embeds.
func (ix *Indexer) CoolDown() bool { return ix.Settings().CoolDown }

// SetSettings stores and saves new settings. Cool-down takes effect from the
// next embed, mid-pass included (the pass reads it before each rest).
// Turning embedding off stops the pass in flight and holds every later one,
// like a pause with no end; turning it back on runs one catch-up pass over
// everything, so edits made while it was off are not missed.
//
// The thread count (Cores) is not applied here: the indexer does not own the
// model. Service.SetSettings passes it to the model manager.
func (ix *Indexer) SetSettings(next EmbeddingSettings) error {
	next = next.normalized()
	previous := ix.Settings()
	ix.settings.Store(&next)
	if next.Enabled != previous.Enabled {
		ix.setStatus(func(s *IndexStatus) { s.Disabled = !next.Enabled })
		if !next.Enabled {
			ix.Cancel()
		}
		// Tell the loop, which re-reads Enabled and holds or catches up.
		ix.poke()
	}
	return saveEmbeddingSettings(ix.opts.PrefsPath, next)
}
