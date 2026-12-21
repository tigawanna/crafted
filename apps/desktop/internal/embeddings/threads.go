package embeddings

import (
	"os"
	"runtime"
	"strconv"

	"github.com/vladimirvivien/litert-go/pkg/litert"
)

// ThreadsEnvVar overrides DefaultThreads, for benchmarking a machine.
const ThreadsEnvVar = "CRAVFTED_EMBEDDING_THREADS"

// maxThreads caps the scaling: past 4 threads one embed gains little and
// each extra thread costs more CPU per row (threads_bench_test.go; docs/desktop.md).
const maxThreads = 4

// DefaultThreads is LiteRT's CPU thread count for this machine: a quarter
// of the logical CPUs, at least 1 and at most maxThreads. An 8-thread laptop
// gets 2, a 16-thread desktop 4, so bigger machines index faster while
// three quarters of the CPU stays free. More threads and more workers load
// the machine the same way (measured), and threads share one model in
// memory, so scaling happens here rather than with extra workers.
//
// The count is fixed when a model opens, so it covers every embed: index
// passes and search queries alike.
func DefaultThreads() int {
	if value, err := strconv.Atoi(os.Getenv(ThreadsEnvVar)); err == nil && value > 0 {
		return value
	}
	return threadsFor(runtime.NumCPU())
}

func threadsFor(logicalCPUs int) int {
	return min(max(logicalCPUs/4, 1), maxThreads)
}

// CoreMode is the user's choice, in Settings → Embeddings, of how much of the
// processor embedding may use. A named string type (rather than a bare
// string) lets the compiler catch a typo'd mode in Go code, and Wails turns
// the constants below into a TypeScript enum for the page.
type CoreMode string

const (
	// CoresBalanced is DefaultThreads: about half the physical cores on a
	// laptop (a quarter of the logical CPUs, up to maxThreads).
	CoresBalanced CoreMode = "balanced"
	// CoresAll ("turbo") gives LiteRT every logical CPU. Indexing finishes
	// sooner on a big machine, but the fans and heat go up with it.
	CoresAll CoreMode = "all"
)

// ThreadsFor is the LiteRT thread count for a mode on this machine.
func ThreadsFor(mode CoreMode) int {
	if mode == CoresAll {
		return max(runtime.NumCPU(), 1)
	}
	return DefaultThreads()
}

// SetThreads changes the thread count for every runtime opened from now on.
// The count is fixed when a model opens, so the active runtime is dropped and
// the next embed opens a fresh one (lazily, through activeRuntime).
//
// The old runtime is closed after mu is released: Close waits for an embed
// in flight, which can take a second or more, and holding mu that long would
// freeze Models() and every other manager call. An embed that copied the old
// pointer just before the swap gets "model closed" and its row is retried by
// the next pass, the same as when the user switches models.
func (m *EmbeddingModelManager) SetThreads(threads int) {
	m.mu.Lock()
	if m.opts.Threads == threads {
		m.mu.Unlock()
		return
	}
	m.opts.Threads = threads
	previous := m.runtime
	m.runtime = nil
	m.mu.Unlock()
	if previous != nil {
		_ = previous.Close()
	}
}

// openOptions are the LiteRT options every model here is compiled with: CPU
// (XNNPACK) only, warnings and up logged, and, when threads > 0, the size of
// XNNPACK's thread pool. Embeds never run in parallel (each runtime holds a
// mutex and the indexer is one goroutine), so this thread pool *inside* one
// embed is what decides how many cores indexing keeps busy.
func openOptions(libDir string, threads int) []litert.OpenOption {
	options := []litert.OpenOption{
		litert.WithLibDir(libDir),
		litert.WithAccelerator(litert.AccelCPU),
		litert.WithLogSeverity(litert.LogWarning),
	}
	if threads > 0 {
		options = append(options, litert.WithCPUOptions(litert.CPUOptions{NumThreads: threads}))
	}
	return options
}
