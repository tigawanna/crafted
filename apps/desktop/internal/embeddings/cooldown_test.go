package embeddings

import (
	"os"
	"path/filepath"
	"testing"
)

func TestCoolDownDefaultsOnAndPersists(t *testing.T) {
	path := filepath.Join(t.TempDir(), "embeddings-indexer.json")

	ix := NewIndexer(IndexerOptions{PrefsPath: path})
	if !ix.CoolDown() {
		t.Fatal("cool-down should be on for a new install")
	}
	if err := ix.SetCoolDown(false); err != nil {
		t.Fatal(err)
	}
	if NewIndexer(IndexerOptions{PrefsPath: path}).CoolDown() {
		t.Fatal("cool-down off was not remembered")
	}

	// A file from a version without the key keeps the default.
	if err := os.WriteFile(path, []byte(`{}`), 0o644); err != nil {
		t.Fatal(err)
	}
	if !NewIndexer(IndexerOptions{PrefsPath: path}).CoolDown() {
		t.Fatal("missing key should keep cool-down on")
	}
}
