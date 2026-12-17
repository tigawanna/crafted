//go:build !linux

package embeddings

// cpuTempC has no portable source on macOS and Windows (both need
// privileged or vendor APIs), so pacing there uses its base duty only.
func cpuTempC() (float64, bool) { return 0, false }
