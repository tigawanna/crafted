//go:build linux

package embeddings

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

// machineProbe reads whole-machine state on Linux for the load benchmark:
// CPU busy share across all cores (/proc/stat), package temperature
// (coretemp), fan speed (dell_smm or any hwmon fan) and average core clock.
// Any sensor that is missing reads as 0.
type machineProbe struct {
	lastBusy, lastTotal uint64
	tempPath, fanPath   string
}

type machineReading struct {
	cpuPercent float64 // all cores busy = 100
	tempC      float64
	fanRPM     float64
	mhz        float64
}

func newMachineProbe() *machineProbe {
	p := &machineProbe{}
	names, _ := filepath.Glob("/sys/class/hwmon/hwmon*/name")
	for _, nameFile := range names {
		dir := filepath.Dir(nameFile)
		name := strings.TrimSpace(readString(nameFile))
		if name == "coretemp" {
			p.tempPath = filepath.Join(dir, "temp1_input") // "Package id 0"
		}
		if p.fanPath == "" {
			if _, err := os.Stat(filepath.Join(dir, "fan1_input")); err == nil {
				p.fanPath = filepath.Join(dir, "fan1_input")
			}
		}
	}
	p.lastBusy, p.lastTotal = cpuTicks()
	return p
}

func (p *machineProbe) read() machineReading {
	busy, total := cpuTicks()
	var cpu float64
	if total > p.lastTotal {
		cpu = 100 * float64(busy-p.lastBusy) / float64(total-p.lastTotal)
	}
	p.lastBusy, p.lastTotal = busy, total
	return machineReading{
		cpuPercent: cpu,
		tempC:      readNumber(p.tempPath) / 1000,
		fanRPM:     readNumber(p.fanPath),
		mhz:        averageMHz(),
	}
}

// cpuTicks sums the "cpu" line of /proc/stat: busy is everything but idle
// and iowait.
func cpuTicks() (busy, total uint64) {
	line, _, _ := strings.Cut(readString("/proc/stat"), "\n")
	fields := strings.Fields(line)
	for i, field := range fields[1:] {
		value, err := strconv.ParseUint(field, 10, 64)
		if err != nil {
			continue
		}
		total += value
		if i != 3 && i != 4 { // idle, iowait
			busy += value
		}
	}
	return busy, total
}

func averageMHz() float64 {
	files, _ := filepath.Glob("/sys/devices/system/cpu/cpu[0-9]*/cpufreq/scaling_cur_freq")
	var sum float64
	for _, file := range files {
		sum += readNumber(file)
	}
	if len(files) == 0 {
		return 0
	}
	return sum / float64(len(files)) / 1000
}

func readString(path string) string {
	data, err := os.ReadFile(path)
	if err != nil {
		return ""
	}
	return string(data)
}

func readNumber(path string) float64 {
	if path == "" {
		return 0
	}
	value, err := strconv.ParseFloat(strings.TrimSpace(readString(path)), 64)
	if err != nil {
		return 0
	}
	return value
}
