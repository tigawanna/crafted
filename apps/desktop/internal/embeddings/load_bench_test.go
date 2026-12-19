//go:build linux

package embeddings

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// TestEmbeddingMachineLoad asks "how hard does indexing push the machine?"
// rather than "how fast is it?". Each scenario embeds for a fixed time after
// the CPU has cooled back down, while a probe samples the whole machine once
// a second: CPU busy across all cores, package temperature, fan speed and
// average clock.
//
//	CRAVFTED_EMBEDDING_BENCH_MODEL=~/.cache/litert-models/embeddinggemma-2-text-270m.litertlm \
//	  go test ./internal/embeddings -run EmbeddingMachineLoad -v -timeout 40m
//
// Close other heavy apps first: the probe sees the whole machine.
// CRAVFTED_EMBEDDING_BENCH_ONLY runs only scenarios whose name contains one
// of its "|"-separated parts.
func TestEmbeddingMachineLoad(t *testing.T) {
	bundle := os.Getenv("CRAVFTED_EMBEDDING_BENCH_MODEL")
	if bundle == "" {
		t.Skip("set CRAVFTED_EMBEDDING_BENCH_MODEL to a .litertlm bundle to run this benchmark")
	}
	duration := time.Duration(envInt("CRAVFTED_EMBEDDING_BENCH_SECONDS", 60)) * time.Second
	docs := benchDocs(200)
	probe := newMachineProbe()
	idle := sampleFor(probe, 10*time.Second, nil)
	t.Logf("idle: cpu %.0f%%, %.0f°C, fan %.0f rpm, %.0f MHz", idle.cpuAvg, idle.tempAvg, idle.fanAvg, idle.mhzAvg)

	scenarios := []struct {
		name             string
		workers, threads int
		paced            bool
	}{
		{"1 worker, 1 thread (before today)", 1, 1, false},
		{"1 worker, 1 thread, heat-paced", 1, 1, true},
		{"2 workers, 1 thread each", 2, 1, false},
		{"2 workers, 1 thread each, heat-paced", 2, 1, true},
		{"1 worker, 2 threads", 1, 2, false},
		{"4 workers, 1 thread each", 4, 1, false},
		{fmt.Sprintf("1 worker, %d threads, heat-paced (default)", DefaultThreads()), 1, DefaultThreads(), true},
	}
	t.Logf("%-36s %8s %9s %13s %13s %13s %7s", "scenario", "rows/min", "cpu ms/row",
		"machine % avg/max", "temp °C avg/max", "fan rpm avg/max", "MHz")
	only := os.Getenv("CRAVFTED_EMBEDDING_BENCH_ONLY") // e.g. "default|before"
	for _, sc := range scenarios {
		if only != "" && !slices.ContainsFunc(strings.Split(only, "|"), func(part string) bool {
			return strings.Contains(sc.name, part)
		}) {
			continue
		}
		coolDown(probe, idle.tempAvg+3, 2*time.Minute)
		rows, cpuMs, stats := loadRun(t, bundle, sc.workers, sc.threads, sc.paced, duration, docs, probe)
		t.Logf("%-36s %8.0f %9.0f %6.0f / %-5.0f %6.0f / %-5.0f %6.0f / %-5.0f %7.0f", sc.name,
			float64(rows)/duration.Minutes(), cpuMs/float64(max(rows, 1)),
			stats.cpuAvg, stats.cpuMax, stats.tempAvg, stats.tempMax, stats.fanAvg, stats.fanMax, stats.mhzAvg)
	}
}

// loadRun runs `workers` goroutines, each with its own model instance (so
// they really run in parallel: one instance serialises its callers), for
// duration. It returns rows embedded, process CPU ms, and the machine stats.
func loadRun(t *testing.T, bundle string, workers, threads int, paced bool, duration time.Duration,
	docs []string, probe *machineProbe) (int64, float64, loadStats) {
	t.Helper()
	managers := make([]*EmbeddingModelManager, workers)
	for i := range managers {
		managers[i] = NewEmbeddingModelManager(EmbeddingModelManagerOptions{
			Catalog:   []EmbeddingModelDescriptor{CustomEmbeddingModelDescriptor(bundle)},
			ModelsDir: filepath.Join(t.TempDir(), fmt.Sprint("models", i)),
			Threads:   threads,
		})
		defer managers[i].Close()
		if _, err := managers[i].Embed(context.Background(), docs[0]); err != nil { // load before timing
			t.Fatal(err)
		}
	}

	ctx, cancel := context.WithTimeout(context.Background(), duration)
	defer cancel()
	var rows atomic.Int64 // written by every worker goroutine at once
	cpuBefore := cpuTime()
	probe.read() // reset the CPU delta to "now"
	var wg sync.WaitGroup
	for i, manager := range managers {
		wg.Go(func() {
			for n := i; ctx.Err() == nil; n += workers {
				started := time.Now()
				if _, err := manager.Embed(ctx, docs[n%len(docs)]); err != nil {
					return // the deadline interrupts the last embed
				}
				rows.Add(1)
				if paced && rest(ctx, time.Since(started), duty(cpuTempC())) != nil {
					return
				}
			}
		})
	}
	stats := sampleFor(probe, duration, ctx.Done())
	wg.Wait()
	return rows.Load(), float64((cpuTime() - cpuBefore).Milliseconds()), stats
}

type loadStats struct {
	cpuAvg, cpuMax, tempAvg, tempMax, fanAvg, fanMax, mhzAvg float64
}

// sampleFor reads the probe once a second until duration passes or stop closes.
func sampleFor(probe *machineProbe, duration time.Duration, stop <-chan struct{}) loadStats {
	var stats loadStats
	var n float64
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	deadline := time.After(duration)
	for {
		select {
		case <-stop:
			return averaged(stats, n)
		case <-deadline:
			return averaged(stats, n)
		case <-ticker.C:
			r := probe.read()
			n++
			stats.cpuAvg += r.cpuPercent
			stats.tempAvg += r.tempC
			stats.fanAvg += r.fanRPM
			stats.mhzAvg += r.mhz
			stats.cpuMax = max(stats.cpuMax, r.cpuPercent)
			stats.tempMax = max(stats.tempMax, r.tempC)
			stats.fanMax = max(stats.fanMax, r.fanRPM)
		}
	}
}

func averaged(stats loadStats, n float64) loadStats {
	if n == 0 {
		return stats
	}
	stats.cpuAvg /= n
	stats.tempAvg /= n
	stats.fanAvg /= n
	stats.mhzAvg /= n
	return stats
}

// coolDown waits until the package is at or below target °C, or limit passes.
func coolDown(probe *machineProbe, target float64, limit time.Duration) {
	deadline := time.Now().Add(limit)
	for time.Now().Before(deadline) {
		if probe.read().tempC <= target {
			return
		}
		time.Sleep(2 * time.Second)
	}
}
