package embeddings

import (
	"os"
	"path/filepath"
	"testing"
)

func TestEmbeddingSettingsDefaultAndPersist(t *testing.T) {
	path := filepath.Join(t.TempDir(), "embeddings-indexer.json")

	ix := NewIndexer(IndexerOptions{PrefsPath: path})
	if got := ix.Settings(); got != DefaultEmbeddingSettings() {
		t.Fatalf("new install settings = %+v, want defaults", got)
	}
	next := EmbeddingSettings{Enabled: false, CoolDown: false, Cores: CoresAll}
	if err := ix.SetSettings(next); err != nil {
		t.Fatal(err)
	}
	if got := NewIndexer(IndexerOptions{PrefsPath: path}).Settings(); got != next {
		t.Fatalf("reloaded settings = %+v, want %+v", got, next)
	}
	if !ix.Status().Disabled {
		t.Fatal("turning embedding off should show in the status")
	}
}

func TestEmbeddingSettingsReadOlderFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "embeddings-indexer.json")
	// The file as the cool-down-only version wrote it.
	if err := os.WriteFile(path, []byte(`{"coolDown":false}`), 0o644); err != nil {
		t.Fatal(err)
	}
	got := LoadEmbeddingSettings(path)
	want := EmbeddingSettings{Enabled: true, CoolDown: false, Cores: CoresBalanced}
	if got != want {
		t.Fatalf("settings = %+v, want %+v", got, want)
	}
}

func TestPaceShareBacksOffUnderHeavyLoad(t *testing.T) {
	calm := machineSignal{tempC: 60, tempOK: true}
	busy := machineSignal{tempC: 60, tempOK: true, othersCPU: 70}
	hot := machineSignal{tempC: 95, tempOK: true}
	cases := []struct {
		name          string
		coolDown      bool
		signal        machineSignal
		wantShare     float64
		wantThrottled bool
	}{
		{"cool-down off, calm: no rests", false, calm, 1, false},
		{"cool-down off, busy machine", false, busy, 1.0 / 3, true},
		{"cool-down off, hot CPU", false, hot, 1.0 / 3, true},
		{"cool-down on, calm", true, calm, 0.5, false},
		{"cool-down on, busy machine", true, busy, 0.2, true},
		{"full memory", false, machineSignal{memoryPercent: 95}, 1.0 / 3, true},
	}
	for _, c := range cases {
		share, throttled := paceShare(c.coolDown, c.signal)
		if share != c.wantShare || throttled != c.wantThrottled {
			t.Errorf("%s: got (%v, %v), want (%v, %v)", c.name, share, throttled, c.wantShare, c.wantThrottled)
		}
	}
}

func TestThreadsForTurboUsesEveryCPU(t *testing.T) {
	if ThreadsFor(CoresAll) < ThreadsFor(CoresBalanced) {
		t.Fatal("turbo should never use fewer threads than balanced")
	}
}
