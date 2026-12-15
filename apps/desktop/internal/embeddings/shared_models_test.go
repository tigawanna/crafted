package embeddings

import (
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"
)

func writeFile(t *testing.T, path, content string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
}

func exists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

func TestAdoptModelsMovesAndDeduplicates(t *testing.T) {
	root := t.TempDir()
	shared := filepath.Join(root, "litert-models")
	legacyA := filepath.Join(root, "AppA", "embeddings")
	legacyB := filepath.Join(root, "AppB", "embeddings")
	writeFile(t, filepath.Join(legacyA, "gemma.litertlm"), "bundle")
	writeFile(t, filepath.Join(legacyA, "gemma", "embedder", "model.tflite"), "tflite")
	// AppB has the same bundle: once AppA's copy is shared it is a duplicate.
	writeFile(t, filepath.Join(legacyB, "gemma.litertlm"), "bundle")
	writeFile(t, filepath.Join(legacyB, "gemma", "embedder", "model.tflite"), "tflite")

	AdoptModels(shared, []string{legacyA, legacyB}, t.Logf)

	if !exists(filepath.Join(shared, "gemma.litertlm")) || !exists(filepath.Join(shared, "gemma", "embedder", "model.tflite")) {
		t.Fatal("bundle and extracted files should be in the shared folder")
	}
	for _, legacy := range []string{legacyA, legacyB} {
		if exists(legacy) {
			t.Fatalf("%s should be gone once its models are shared", legacy)
		}
	}
}

func TestAdoptModelsKeepsADifferentCopy(t *testing.T) {
	root := t.TempDir()
	shared := filepath.Join(root, "litert-models")
	legacy := filepath.Join(root, "App", "embeddings")
	writeFile(t, filepath.Join(shared, "gemma.litertlm"), "bundle v2")
	writeFile(t, filepath.Join(legacy, "gemma.litertlm"), "bundle")

	AdoptModels(shared, []string{legacy}, t.Logf)

	// Sizes differ, so neither copy is provably redundant: keep both.
	if !exists(filepath.Join(legacy, "gemma.litertlm")) {
		t.Fatal("a bundle that differs from the shared one must not be deleted")
	}
}

func TestModelUseRegistry(t *testing.T) {
	dir := t.TempDir()
	for _, use := range []struct{ app, model string }{
		{"CraVfted", "gemma-270m"},
		{"Tangerine", "gemma-270m"},
		{"Other", "gemma-740m"},
	} {
		if err := recordModelUse(dir, use.app, use.model); err != nil {
			t.Fatal(err)
		}
	}
	if got := otherModelUsers(dir, "CraVfted", "gemma-270m"); !slices.Equal(got, []string{"Tangerine"}) {
		t.Fatalf("other users of gemma-270m = %v, want [Tangerine]", got)
	}
	// Switching models overwrites the app's one entry.
	if err := recordModelUse(dir, "Tangerine", "gemma-740m"); err != nil {
		t.Fatal(err)
	}
	if got := otherModelUsers(dir, "CraVfted", "gemma-270m"); len(got) != 0 {
		t.Fatalf("other users after Tangerine switched = %v, want none", got)
	}
}

func TestSweepPartFilesKeepsYoungOnes(t *testing.T) {
	dir := t.TempDir()
	old := filepath.Join(dir, "gemma.litertlm.123.part")
	young := filepath.Join(dir, "gemma.litertlm.456.part")
	writeFile(t, old, "x")
	writeFile(t, young, "x")
	past := time.Now().Add(-48 * time.Hour)
	if err := os.Chtimes(old, past, past); err != nil {
		t.Fatal(err)
	}
	sweepPartFiles(dir, 24*time.Hour)
	if exists(old) || !exists(young) {
		t.Fatalf("old exists=%v young exists=%v; want only the young one kept", exists(old), exists(young))
	}
}
