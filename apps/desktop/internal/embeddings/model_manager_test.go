package embeddings

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
)

// localCatalog builds descriptors backed by real (but empty-ish) local files:
// SelectModel only checks that the file exists, it never opens it.
func localCatalog(t *testing.T) []EmbeddingModelDescriptor {
	t.Helper()
	dir := t.TempDir()
	write := func(name string) string {
		path := filepath.Join(dir, name)
		if err := os.WriteFile(path, []byte("model"), 0o644); err != nil {
			t.Fatal(err)
		}
		return path
	}
	return []EmbeddingModelDescriptor{
		{ID: "first", Name: "First", Source: write("first.litertlm"), FileName: "first.litertlm", Format: EmbeddingModelFormatBundle, ModelKey: "space-a"},
		{ID: "second", Name: "Second", Source: write("second.litertlm"), FileName: "second.litertlm", Format: EmbeddingModelFormatBundle, ModelKey: "space-b"},
		{ID: "missing", Name: "Missing", Source: filepath.Join(dir, "missing.litertlm"), FileName: "missing.litertlm", Format: EmbeddingModelFormatBundle},
	}
}

func TestEmbeddingModelManagerModelsAndSelection(t *testing.T) {
	ctx := context.Background()
	preferencesPath := filepath.Join(t.TempDir(), "embeddings.json")
	manager := NewEmbeddingModelManager(EmbeddingModelManagerOptions{
		Catalog:         localCatalog(t),
		ModelsDir:       t.TempDir(),
		PreferencesPath: preferencesPath,
	})
	defer manager.Close()

	models, err := manager.Models()
	if err != nil {
		t.Fatal(err)
	}
	if len(models) != 3 || !models[0].Downloaded || models[2].Downloaded {
		t.Fatalf("models = %+v", models)
	}
	if !models[0].Active {
		t.Fatalf("first catalog entry should be active by default: %+v", models)
	}

	if err := manager.SelectModel(ctx, "second"); err != nil {
		t.Fatalf("select second: %v", err)
	}
	if got := manager.ActiveModel(); got != "second" {
		t.Fatalf("active = %q, want second", got)
	}

	// A new manager (next app launch) restores the persisted choice.
	restored := NewEmbeddingModelManager(EmbeddingModelManagerOptions{
		Catalog:         localCatalog(t),
		ModelsDir:       t.TempDir(),
		PreferencesPath: preferencesPath,
	})
	defer restored.Close()
	if got := restored.ActiveModel(); got != "second" {
		t.Fatalf("restored active = %q, want second", got)
	}
}

func TestEmbeddingModelManagerSelectRequiresDownload(t *testing.T) {
	manager := NewEmbeddingModelManager(EmbeddingModelManagerOptions{
		Catalog:   localCatalog(t),
		ModelsDir: t.TempDir(),
	})
	defer manager.Close()
	if err := manager.SelectModel(context.Background(), "missing"); err == nil {
		t.Fatal("expected an error selecting a model that is not downloaded")
	}
}

func TestEmbeddingModelManagerEmbedWithoutModel(t *testing.T) {
	manager := NewEmbeddingModelManager(EmbeddingModelManagerOptions{
		Catalog: []EmbeddingModelDescriptor{{
			ID: "missing", Name: "Missing", Source: "/nonexistent/model.litertlm",
			FileName: "model.litertlm", Format: EmbeddingModelFormatBundle,
		}},
		ModelsDir: t.TempDir(),
	})
	defer manager.Close()
	_, err := manager.Embed(context.Background(), "hello")
	if !errors.Is(err, ErrNotReady) {
		t.Fatalf("Embed error = %v, want ErrNotReady", err)
	}
}
