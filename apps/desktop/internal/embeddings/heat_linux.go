package embeddings

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
)

// On Linux the CPU package temperature is in /sys/class/hwmon, under the
// sensor named "coretemp" (Intel) or "k10temp" (AMD). The path is looked up
// once; sync.OnceValue runs the func the first time and caches its result
// for every later call, from any goroutine.
var tempSensor = sync.OnceValue(func() string {
	names, _ := filepath.Glob("/sys/class/hwmon/hwmon*/name")
	for _, nameFile := range names {
		switch strings.TrimSpace(readFile(nameFile)) {
		case "coretemp", "k10temp":
			return filepath.Join(filepath.Dir(nameFile), "temp1_input")
		}
	}
	return ""
})

// cpuTempC reports the CPU package temperature in °C; ok is false when this
// machine exposes none.
func cpuTempC() (float64, bool) {
	path := tempSensor()
	if path == "" {
		return 0, false
	}
	milli, err := strconv.ParseFloat(strings.TrimSpace(readFile(path)), 64)
	if err != nil {
		return 0, false
	}
	return milli / 1000, true
}

func readFile(path string) string {
	data, err := os.ReadFile(path)
	if err != nil {
		return ""
	}
	return string(data)
}
