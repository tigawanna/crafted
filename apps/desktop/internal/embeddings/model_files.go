package embeddings

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// DeleteModel removes a downloaded model: the bundle and the .tflite files
// extracted from it. Deleting the active model closes its runtime; the choice
// stays, so the next Prepare downloads it again. Local files named by
// CRAVFTED_EMBEDDING_MODEL are never deleted.
func (m *EmbeddingModelManager) DeleteModel(id string) error {
	descriptor, ok := m.descriptor(id)
	if !ok {
		return fmt.Errorf("embeddings: unknown model %q", id)
	}
	if remote, _ := describeModelSource(descriptor.Source); !remote {
		return fmt.Errorf("embeddings: %q is a local file; delete it yourself", descriptor.Source)
	}
	// downloadMu first, so a delete never races a download of the same
	// file. mu is taken (briefly) inside, never the other way round: always
	// locking in one order is what rules out a deadlock between the two.
	m.downloadMu.Lock()
	defer m.downloadMu.Unlock()

	m.mu.Lock()
	var closing EmbeddingRuntime
	if m.activeID == id {
		closing, m.runtime = m.runtime, nil
	}
	m.mu.Unlock()
	// Close outside mu: it waits for an embed in flight, and that embed
	// must not be stuck behind us holding mu.
	if closing != nil {
		_ = closing.Close()
	}
	if err := os.RemoveAll(m.extractDir(descriptor)); err != nil {
		return fmt.Errorf("embeddings: delete %s: %w", id, err)
	}
	if err := os.Remove(m.localPath(descriptor)); err != nil && !os.IsNotExist(err) {
		return fmt.Errorf("embeddings: delete %s: %w", id, err)
	}
	return nil
}

// ModelsDir is where downloaded models live.
func (m *EmbeddingModelManager) ModelsDir() string { return m.opts.ModelsDir }

// extractDir is where EmbeddingGemmaModel unpacks a bundle's .tflite files:
// the bundle's name without its extension, next to it in ModelsDir.
func (m *EmbeddingModelManager) extractDir(descriptor EmbeddingModelDescriptor) string {
	base := descriptor.FileName
	return filepath.Join(m.opts.ModelsDir, strings.TrimSuffix(base, filepath.Ext(base)))
}

// dirSize adds up the files under dir (0 when it doesn't exist).
func dirSize(dir string) int64 {
	var total int64
	// WalkDir calls the func literal (a closure: it updates total from the
	// enclosing function) once per file and folder.
	_ = filepath.WalkDir(dir, func(_ string, entry fs.DirEntry, err error) error {
		if err != nil {
			return nil // skip what we can't read; a size is only a hint
		}
		if info, infoErr := entry.Info(); infoErr == nil && !entry.IsDir() {
			total += info.Size()
		}
		return nil
	})
	return total
}

// Ready reports whether the active model is downloaded and has a runtime,
// so Embed won't return ErrNotReady.
func (m *EmbeddingModelManager) Ready() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.runtime != nil
}
