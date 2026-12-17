//go:build linux || darwin

package embeddings

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"testing"
	"time"
)

// TestEmbeddingThreads measures how LiteRT's thread count trades speed for
// CPU on this machine. It needs a real bundle:
//
//	CRAVFTED_EMBEDDING_BENCH_MODEL=~/.cache/litert-models/embeddinggemma-2-text-270m.litertlm \
//	  go test ./internal/embeddings -run EmbeddingThreads -v -timeout 30m
//
// For each thread count it embeds the same documents and reports:
//   - docs/s: throughput (wall clock)
//   - cpu ms/doc: CPU time spent per document, summed over all threads.
//     This is the heat: the fans react to it, not to wall time.
//   - cores: average cores busy during the run (cpu / wall).
//
// The "callers" rows run several goroutines calling Embed at once, to show
// that the runtime's mutex serialises them (throughput stays flat).
func TestEmbeddingThreads(t *testing.T) {
	bundle := os.Getenv("CRAVFTED_EMBEDDING_BENCH_MODEL")
	if bundle == "" {
		t.Skip("set CRAVFTED_EMBEDDING_BENCH_MODEL to a .litertlm bundle to run this benchmark")
	}
	docs := benchDocs(envInt("CRAVFTED_EMBEDDING_BENCH_DOCS", 40))
	t.Logf("%d docs of ~%d chars, %d logical CPUs", len(docs), len(docs[0]), cpuCount())
	t.Logf("%-14s %8s %10s %12s %6s", "run", "docs/s", "ms/doc", "cpu ms/doc", "cores")

	for _, threads := range []int{1, 2, 4, 0} {
		row := runBench(t, bundle, threads, 1, docs)
		t.Logf("%-14s %8.2f %10.1f %12.1f %6.2f", fmt.Sprintf("threads=%s", threadLabel(threads)),
			row.docsPerSec, row.msPerDoc, row.cpuMsPerDoc, row.cores)
	}
	for _, callers := range []int{2, 4} {
		row := runBench(t, bundle, 0, callers, docs)
		t.Logf("%-14s %8.2f %10.1f %12.1f %6.2f", fmt.Sprintf("callers=%d", callers),
			row.docsPerSec, row.msPerDoc, row.cpuMsPerDoc, row.cores)
	}
}

type benchRow struct {
	docsPerSec, msPerDoc, cpuMsPerDoc, cores float64
}

func runBench(t *testing.T, bundle string, threads, callers int, docs []string) benchRow {
	t.Helper()
	ctx := context.Background()
	manager := NewEmbeddingModelManager(EmbeddingModelManagerOptions{
		Catalog:   []EmbeddingModelDescriptor{CustomEmbeddingModelDescriptor(bundle)},
		ModelsDir: filepath.Join(t.TempDir(), "models"),
		Threads:   threads,
	})
	// defer runs when runBench returns: each row gets a fresh runtime.
	defer manager.Close()
	for range 3 { // warm-up: the first embeds compile and page in the model
		if _, err := manager.Embed(ctx, docs[0]); err != nil {
			t.Fatal(err)
		}
	}

	cpuBefore := cpuTime()
	start := time.Now()
	// A WaitGroup counts the caller goroutines: wg.Go adds one and starts
	// it, Done runs when it returns, and Wait blocks until all have.
	var wg sync.WaitGroup
	next := make(chan string)
	for range callers {
		wg.Go(func() {
			// range over a channel receives until it is closed.
			for doc := range next {
				if _, err := manager.Embed(ctx, doc); err != nil {
					t.Error(err)
				}
			}
		})
	}
	for _, doc := range docs {
		next <- doc
	}
	close(next) // ends every caller's range loop
	wg.Wait()
	wall := time.Since(start)
	cpu := cpuTime() - cpuBefore

	n := float64(len(docs))
	return benchRow{
		docsPerSec:  n / wall.Seconds(),
		msPerDoc:    float64(wall.Milliseconds()) / n,
		cpuMsPerDoc: float64(cpu.Milliseconds()) / n,
		cores:       cpu.Seconds() / wall.Seconds(),
	}
}

// cpuTime is the user + system CPU time this process has used so far, across
// all its threads (LiteRT's included).
func cpuTime() time.Duration {
	var usage syscall.Rusage
	if err := syscall.Getrusage(syscall.RUSAGE_SELF, &usage); err != nil {
		return 0
	}
	return time.Duration(usage.Utime.Nano() + usage.Stime.Nano())
}

// benchDocs builds n distinct job-description-sized documents.
func benchDocs(n int) []string {
	base := "Senior backend engineer building payment APIs in Go and Postgres. " +
		"Led the migration from a monolith to event-driven services, cut p99 latency by 40%, " +
		"mentored four engineers and owned on-call for the billing platform. " +
		"Comfortable with Kubernetes, Terraform, gRPC and observability tooling. "
	docs := make([]string, n)
	for i := range docs {
		docs[i] = fmt.Sprintf("Document %d. %s%s", i, base, strings.Repeat("Shipped feature "+strconv.Itoa(i)+". ", 6))
	}
	return docs
}

func envInt(name string, fallback int) int {
	if value, err := strconv.Atoi(os.Getenv(name)); err == nil && value > 0 {
		return value
	}
	return fallback
}

func threadLabel(threads int) string {
	if threads == 0 {
		return "auto"
	}
	return strconv.Itoa(threads)
}

func cpuCount() int { return runtime.NumCPU() }
