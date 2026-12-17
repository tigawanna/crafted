package embeddings

import (
	"context"
	"time"
)

// Background index passes are paced: after each embed the indexer rests for
// as long as the embed took, so the core it uses is busy about half the
// time instead of all of it.
//
// Measured 2026-12-17 on an i5-8365U with EmbeddingGemma 270M
// (TestEmbeddingThreads in threads_bench_test.go, docs/desktop/06): LiteRT
// runs one thread by default, so a pass never used more than one core. It
// used that core flat out (about 0.4 s per row, back to back) for as long as
// the pass lasted, which holds a laptop CPU in turbo and spins up the fans.
// More threads finish sooner but cost more CPU per row (2 threads: 1.7×
// faster for +14 % CPU; 4 threads: 2.75× for +40 %), so the cap stays at one
// thread and the pacing does the cooling.
//
// Manual passes (the Re-index button, a model switch or download) are not
// paced: the user is waiting for those.
const backgroundDuty = 0.5

// maxRest bounds one rest, in case a single embed was unusually slow.
const maxRest = 2 * time.Second

// rest waits off the remainder of the duty cycle after an embed that took
// busy. It returns early with ctx's error when the pass is stopped, so Stop,
// Pause and app exit never wait on a sleeping indexer.
func rest(ctx context.Context, busy time.Duration) error {
	pause := min(time.Duration(float64(busy)*(1-backgroundDuty)/backgroundDuty), maxRest)
	if pause <= 0 {
		return nil
	}
	timer := time.NewTimer(pause)
	// defer Stop frees the timer if ctx wins the select below.
	defer timer.Stop()
	// select waits for whichever comes first: the pause ending or the pass
	// being cancelled.
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-timer.C:
		return nil
	}
}
