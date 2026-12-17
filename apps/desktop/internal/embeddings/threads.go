package embeddings

import (
	"github.com/vladimirvivien/litert-go/pkg/litert"
)

// openOptions are the LiteRT options every model here is compiled with: CPU
// (XNNPACK) only, warnings and up logged, and, when threads > 0, a cap on
// XNNPACK's thread pool. Embeds never run in parallel (each runtime holds a
// mutex and the indexer is one goroutine), so the thread pool *inside* one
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
