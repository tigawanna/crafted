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
// each extra thread costs more CPU per row (docs/desktop/06).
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
