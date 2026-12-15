package embeddings

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// DeleteModel removes a downloaded model: the bundle and the .tflite files
// extracted from it. ModelsDir is shared, so this deletes it for every app
// using it (the settings page warns, from SharedWith); an app that has it
// open keeps working until it closes it on Linux and macOS, and on Windows
// the delete fails while another app has the file open. Deleting the active model closes its runtime; the choice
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

// revealPath is what RevealModel shows: the model file when it exists (the
// file manager selects it), otherwise the folder it would go in.
func (m *EmbeddingModelManager) revealPath(id string) string {
	if descriptor, ok := m.descriptor(id); ok && m.downloaded(descriptor) {
		return m.localPath(descriptor)
	}
	return m.opts.ModelsDir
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
	return m.activeRuntime() != nil
}
