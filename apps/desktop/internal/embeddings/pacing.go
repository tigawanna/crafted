package embeddings

import (
	"context"
	"time"
)

// Background index passes are paced: after each embed the indexer rests, so
// the cores it uses are busy only part of the time, and it rests longer as
// the CPU heats up.
//
// Measured 2026-12-17 on an i5-8365U with EmbeddingGemma 270M
// (load_bench_test.go; summary in docs/desktop.md): any unpaced pass, even on one core,
// held the package at its 98–99 °C limit, because one core in full turbo is
// enough to get there. Spreading the work over more cores without rests
// only went faster at the same heat. Rests are what cooled it: about 20 °C
// lower on average, fans ~700 rpm slower.
//
// Manual passes (the Re-index button, a model switch or download) skip the
// cool-down rests: the user is waiting for those. The automatic cool-down in
// throttle.go still applies to every pass when the machine is under heavy
// load.

// maxRest bounds one rest, in case a single embed was unusually slow.
const maxRest = 3 * time.Second

// duty is the share of time the indexer may be busy, given the CPU package
// temperature (ok false: the machine doesn't report one).
func duty(tempC float64, ok bool) float64 {
	switch {
	case !ok || tempC < 80:
		return 0.5 // busy as long as it rests
	case tempC < 90:
		return 1.0 / 3 // rests twice as long as it works
	default:
		return 0.2 // near the throttle point: rests four times as long
	}
}

// rest waits off the remainder of the duty cycle after an embed that took
// busy, given the share of time embedding may be busy (paceShare in
// throttle.go; 1 means no rest). It returns early with ctx's error when the
// pass is stopped, so Stop, Pause and app exit never wait on a sleeping
// indexer.
func rest(ctx context.Context, busy time.Duration, share float64) error {
	if share >= 1 || share <= 0 {
		return nil
	}
	pause := min(time.Duration(float64(busy)*(1-share)/share), maxRest)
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
