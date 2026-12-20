package files

import (
	"encoding/base64"
	"os"
	"path/filepath"
	"testing"
)

// newTestService swaps the real dialog for answer, and records the folder
// each prompt opened in.
func newTestService(t *testing.T, answer func(dir, name string) string) (*Service, *[]string) {
	t.Helper()
	root := t.TempDir()
	opened := []string{}
	s := NewService(filepath.Join(root, "state", "save-folder.json"), filepath.Join(root, "Documents"), nil)
	if err := os.MkdirAll(s.defaultDir, 0o700); err != nil {
		t.Fatal(err)
	}
	// A closure: it captures opened and answer from this function.
	s.prompt = func(dir, name string) (string, error) {
		opened = append(opened, dir)
		return answer(dir, name), nil
	}
	return s, &opened
}

func encode(s string) string { return base64.StdEncoding.EncodeToString([]byte(s)) }

func TestSaveFileWritesWhereChosenAndRemembersTheFolder(t *testing.T) {
	picked := filepath.Join(t.TempDir(), "jobs")
	if err := os.MkdirAll(picked, 0o700); err != nil {
		t.Fatal(err)
	}
	s, opened := newTestService(t, func(_, name string) string { return filepath.Join(picked, name) })

	path, err := s.SaveFile("resume.pdf", encode("%PDF-1"))
	if err != nil {
		t.Fatal(err)
	}
	if got, _ := os.ReadFile(path); string(got) != "%PDF-1" || filepath.Dir(path) != picked {
		t.Fatalf("saved %q at %s", got, path)
	}
	if _, err := s.SaveFile("again.pdf", encode("%PDF-2")); err != nil {
		t.Fatal(err)
	}
	if (*opened)[0] != s.defaultDir || (*opened)[1] != picked {
		t.Fatalf("dialog opened in %v, want default then %s", *opened, picked)
	}
}

func TestSaveFileCancelWritesNothing(t *testing.T) {
	s, _ := newTestService(t, func(_, _ string) string { return "" })
	path, err := s.SaveFile("resume.pdf", encode("%PDF"))
	if err != nil || path != "" {
		t.Fatalf("cancel returned (%q, %v), want (\"\", nil)", path, err)
	}
	if _, err := os.Stat(s.statePath); !os.IsNotExist(err) {
		t.Fatal("a cancelled save remembered a folder")
	}
}

func TestSaveFileKeepsTheExtension(t *testing.T) {
	dir := t.TempDir()
	s, _ := newTestService(t, func(_, _ string) string { return filepath.Join(dir, "my resume") })
	path, err := s.SaveFile("resume.pdf", encode("%PDF"))
	if err != nil {
		t.Fatal(err)
	}
	if filepath.Base(path) != "my resume.pdf" {
		t.Fatalf("saved as %s, want my resume.pdf", filepath.Base(path))
	}
}

func TestStartDirFallsBackWhenTheFolderIsGone(t *testing.T) {
	gone := filepath.Join(t.TempDir(), "deleted")
	s, _ := newTestService(t, func(_, _ string) string { return "" })
	s.rememberDir(gone)
	if got := s.startDir(); got != s.defaultDir {
		t.Fatalf("startDir = %s, want the default %s", got, s.defaultDir)
	}
}
