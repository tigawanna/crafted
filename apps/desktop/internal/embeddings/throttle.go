package embeddings

import "github.com/tigawanna/crafted/apps/desktop/internal/telemetry"

// Automatic cool-down. Whatever the user picked (cool-down off, every core),
// embedding backs off on its own when the machine is under heavy load, so the
// app keeps going without dragging the rest of the computer down with it. It
// only adds rests between embeds; it never lowers the thread count, because
// reopening the model to do that costs more than it saves.

const (
	// hotTempC is near where laptop CPUs start throttling themselves.
	hotTempC = 90
	// busyOthersCPU: other programs together use this share of the machine
	// (all cores = 100). Embedding's own CPU is left out, or turbo mode would
	// always count as "heavy load" by itself.
	busyOthersCPU = 50
	// fullMemoryPercent of RAM in use: the OS is close to swapping.
	fullMemoryPercent = 90
)

// machineSignal is the part of the machine's state pacing looks at. It is a
// plain struct so tests can describe a machine without one.
type machineSignal struct {
	tempC         float64
	tempOK        bool
	othersCPU     float64
	memoryPercent float64
}

// readMachineSignal samples the machine (telemetry.Machine caches the reading
// for a second, so calling this after every embed is cheap).
func readMachineSignal() machineSignal {
	load := telemetry.Machine()
	signal := machineSignal{othersCPU: max(load.CPUPercent-load.AppCPUPercent, 0)}
	signal.tempC, signal.tempOK = cpuTempC()
	if load.MemTotalBytes > 0 {
		signal.memoryPercent = float64(load.MemUsedBytes) / float64(load.MemTotalBytes) * 100
	}
	return signal
}

// heavy reports whether the machine is under heavy load.
func (s machineSignal) heavy() bool {
	return (s.tempOK && s.tempC >= hotTempC) ||
		s.othersCPU >= busyOthersCPU ||
		s.memoryPercent >= fullMemoryPercent
}

// paceShare is the share of time embedding may be busy (1: no rests at all),
// and whether the automatic cool-down is what set it.
func paceShare(coolDown bool, signal machineSignal) (share float64, throttled bool) {
	heavy := signal.heavy()
	switch {
	case coolDown && heavy:
		return 0.2, true // rests four times as long as it works
	case coolDown:
		return duty(signal.tempC, signal.tempOK), false
	case heavy:
		return 1.0 / 3, true // cool-down off, but the machine needs a break
	default:
		return 1, false
	}
}
