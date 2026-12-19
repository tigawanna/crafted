package telemetry

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/shirou/gopsutil/v4/cpu"
	"github.com/shirou/gopsutil/v4/mem"
	"github.com/shirou/gopsutil/v4/process"
)

// The rest of this package measures the app itself. This file measures the
// whole machine: total CPU, memory and (where the OS tells us) the GPU. The
// Embeddings page shows these as small widgets, and the embedding indexer
// reads them to cool down on its own when the machine is under heavy load.
//
// Unlike the sampler, this works even when the user has turned the
// performance monitor off: throttling must not depend on a display setting.

// MachineLoad is one reading of the whole machine.
type MachineLoad struct {
	At int64 `json:"at"` // Unix milliseconds
	// CPUPercent is every core together (all busy = 100).
	CPUPercent float64 `json:"cpuPercent"`
	// AppCPUPercent is this app's Go process on the same scale, so callers
	// can tell "the machine is busy" from "we are what keeps it busy".
	AppCPUPercent float64 `json:"appCpuPercent"`
	Cores         int     `json:"cores"`
	MemUsedBytes  uint64  `json:"memUsedBytes"`
	MemTotalBytes uint64  `json:"memTotalBytes"`
	// GPU is nil when no GPU could be read (no driver interface we know).
	GPU *GPULoad `json:"gpu,omitempty"`
}

// GPULoad is what the driver reports about the first GPU. Busy percentages
// are only exposed by some drivers (AMD through sysfs, NVIDIA through
// nvidia-smi); Intel integrated GPUs give a name but no busy figure.
type GPULoad struct {
	Name          string  `json:"name"`
	HasPercent    bool    `json:"hasPercent"`
	Percent       float64 `json:"percent"`
	MemUsedBytes  uint64  `json:"memUsedBytes,omitempty"`
	MemTotalBytes uint64  `json:"memTotalBytes,omitempty"`
}

// machineMinInterval spaces real reads: callers (a polling page, the indexer
// after every embed) get the cached reading in between. cpu.Percent(0, ...)
// measures since its previous call, so reading too often would also make the
// figure jumpy.
const machineMinInterval = time.Second

// gpuMinInterval spaces nvidia-smi runs, which start a process each time.
const gpuMinInterval = 5 * time.Second

// machineReader caches the last reading. A package-level value is fine here:
// there is one machine, and every caller wants the same numbers.
var machineReader struct {
	mu      sync.Mutex
	self    *process.Process
	last    MachineLoad
	gpu     *GPULoad
	gpuRead time.Time
}

// Machine returns the current machine load, re-reading at most once a second.
// Safe to call from any goroutine.
func Machine() MachineLoad {
	r := &machineReader
	r.mu.Lock()
	// defer unlocks on every return path below.
	defer r.mu.Unlock()
	now := time.Now()
	if now.Sub(time.UnixMilli(r.last.At)) < machineMinInterval {
		return r.last
	}
	load := MachineLoad{At: now.UnixMilli(), Cores: runtime.NumCPU()}
	// false: one figure for all cores together rather than one per core.
	if percents, err := cpu.Percent(0, false); err == nil && len(percents) > 0 {
		load.CPUPercent = percents[0]
	}
	if r.self == nil {
		// Kept between calls: Percent(0) measures since the previous call on
		// the same value, so a fresh one each time would always read 0.
		r.self, _ = process.NewProcess(int32(os.Getpid()))
	}
	if r.self != nil {
		if percent, err := r.self.Percent(0); err == nil {
			load.AppCPUPercent = percent / float64(max(load.Cores, 1))
		}
	}
	if vm, err := mem.VirtualMemory(); err == nil {
		load.MemUsedBytes = vm.Used
		load.MemTotalBytes = vm.Total
	}
	if now.Sub(r.gpuRead) >= gpuMinInterval {
		r.gpu = readGPU()
		r.gpuRead = now
	}
	load.GPU = r.gpu
	r.last = load
	return load
}

// readGPU tries the sources we know, cheapest first.
func readGPU() *GPULoad {
	if gpu := readSysfsGPU(); gpu != nil && gpu.HasPercent {
		return gpu
	}
	if gpu := readNvidiaSMI(); gpu != nil {
		return gpu
	}
	// Fall back to a name-only entry (e.g. an Intel iGPU) so the page can say
	// "GPU found, usage not reported" instead of nothing.
	return readSysfsGPU()
}

// readSysfsGPU reads Linux's DRM sysfs: amdgpu exposes gpu_busy_percent and
// VRAM counters; every driver exposes the PCI vendor id.
func readSysfsGPU() *GPULoad {
	if runtime.GOOS != "linux" {
		return nil
	}
	devices, _ := filepath.Glob("/sys/class/drm/card[0-9]*/device")
	var fallback *GPULoad
	for _, device := range devices {
		vendor := strings.TrimSpace(readText(filepath.Join(device, "vendor")))
		if vendor == "" {
			continue
		}
		gpu := &GPULoad{Name: gpuVendorName(vendor)}
		if busy, err := strconv.ParseFloat(strings.TrimSpace(readText(filepath.Join(device, "gpu_busy_percent"))), 64); err == nil {
			gpu.HasPercent = true
			gpu.Percent = busy
			gpu.MemUsedBytes = readUint(filepath.Join(device, "mem_info_vram_used"))
			gpu.MemTotalBytes = readUint(filepath.Join(device, "mem_info_vram_total"))
			return gpu
		}
		if fallback == nil {
			fallback = gpu
		}
	}
	return fallback
}

// readNvidiaSMI asks NVIDIA's own tool, when it is installed (Linux and
// Windows). The timeout keeps a hung driver from stalling the caller.
func readNvidiaSMI() *GPULoad {
	path, err := exec.LookPath("nvidia-smi")
	if err != nil {
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	out, err := exec.CommandContext(ctx, path,
		"--query-gpu=name,utilization.gpu,memory.used,memory.total",
		"--format=csv,noheader,nounits").Output()
	if err != nil {
		return nil
	}
	line, _, _ := strings.Cut(strings.TrimSpace(string(out)), "\n")
	fields := strings.Split(line, ",")
	if len(fields) < 4 {
		return nil
	}
	gpu := &GPULoad{Name: strings.TrimSpace(fields[0])}
	if busy, err := strconv.ParseFloat(strings.TrimSpace(fields[1]), 64); err == nil {
		gpu.HasPercent = true
		gpu.Percent = busy
	}
	// nvidia-smi reports memory in MiB.
	if used, err := strconv.ParseUint(strings.TrimSpace(fields[2]), 10, 64); err == nil {
		gpu.MemUsedBytes = used << 20
	}
	if total, err := strconv.ParseUint(strings.TrimSpace(fields[3]), 10, 64); err == nil {
		gpu.MemTotalBytes = total << 20
	}
	return gpu
}

func gpuVendorName(pciVendor string) string {
	switch strings.ToLower(pciVendor) {
	case "0x1002":
		return "AMD GPU"
	case "0x10de":
		return "NVIDIA GPU"
	case "0x8086":
		return "Intel GPU"
	default:
		return "GPU"
	}
}

func readText(path string) string {
	raw, err := os.ReadFile(path)
	if err != nil {
		return ""
	}
	return string(raw)
}

func readUint(path string) uint64 {
	value, _ := strconv.ParseUint(strings.TrimSpace(readText(path)), 10, 64)
	return value
}
