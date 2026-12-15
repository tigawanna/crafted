package embeddings

import (
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"
)

// sharedModelsFolder is the folder under the OS cache dir that every app using
// this convention keeps LiteRT models in (CraVfted, Tangerine, ...). One app
// downloads EmbeddingGemma once and the others find it there, instead of each
// app keeping its own 160–480 MB copy. The LiteRT runtime library is shared
// the same way already, by litert-go, in a sibling folder ("litert-go").
//
// Layout, identical in every app so they can read each other's files:
//
//	litert-models/
//	  embeddinggemma-2-text-270m.litertlm   the downloaded bundle
//	  embeddinggemma-2-text-270m/           .tflite files extracted from it
//	  apps/CraVfted.json                    which model each app has active
const sharedModelsFolder = "litert-models"

// SharedModelsDir returns the shared folder: ~/.cache/litert-models on Linux,
// ~/Library/Caches/litert-models on macOS, %LocalAppData%\litert-models on
// Windows. A cache folder fits: everything in it can be downloaded again.
func SharedModelsDir() (string, error) {
	cache, err := os.UserCacheDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(cache, sharedModelsFolder), nil
}

// AdoptModels moves models an older version of an app kept in its own folder
// (legacy) into the shared one, so nothing is downloaded twice. A model the
// shared folder already has is removed from legacy instead, when the bundle
// sizes match. Failures are logged and skipped: the worst case is a download.
func AdoptModels(shared string, legacy []string, logf func(string, ...any)) {
	if logf == nil {
		logf = func(string, ...any) {}
	}
	if err := os.MkdirAll(shared, 0o755); err != nil {
		logf("embeddings: create %s: %v", shared, err)
		return
	}
	for _, dir := range legacy {
		entries, err := os.ReadDir(dir)
		if err != nil {
			continue // most installs never had this folder
		}
		for _, entry := range entries {
			if entry.IsDir() || !strings.EqualFold(filepath.Ext(entry.Name()), ".litertlm") {
				continue
			}
			adoptBundle(dir, shared, entry.Name(), logf)
		}
		// Remove the old folder only if nothing else is left in it; Remove
		// refuses a non-empty directory, which is the check.
		_ = os.Remove(dir)
	}
}

// adoptBundle moves one bundle and its extracted folder from dir to shared.
func adoptBundle(dir, shared, name string, logf func(string, ...any)) {
	from := filepath.Join(dir, name)
	to := filepath.Join(shared, name)
	extracted := strings.TrimSuffix(name, filepath.Ext(name))
	fromInfo, err := os.Stat(from)
	if err != nil {
		return
	}
	if toInfo, err := os.Stat(to); err == nil {
		if toInfo.Size() == fromInfo.Size() {
			_ = os.Remove(from)
			_ = os.RemoveAll(filepath.Join(dir, extracted))
			logf("embeddings: %s is already shared; removed the copy in %s", name, dir)
		}
		return
	}
	// os.Rename is a cheap move on one disk. Across disks it fails, and we
	// leave the file where it is rather than copy 400 MB at startup.
	if err := os.Rename(from, to); err != nil {
		logf("embeddings: move %s to %s: %v", from, shared, err)
		return
	}
	// The extracted .tflite files are rebuilt from the bundle when missing,
	// so a failed move here only costs a re-extract.
	_ = os.Rename(filepath.Join(dir, extracted), filepath.Join(shared, extracted))
	logf("embeddings: moved %s to the shared folder %s", name, shared)
}

// modelUse is one app's entry in the shared folder's apps/ registry.
type modelUse struct {
	App       string    `json:"app"`
	Model     string    `json:"model"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// staleModelUse is when another app's entry stops counting: an app that has
// not started in this long was probably uninstalled.
const staleModelUse = 90 * 24 * time.Hour

// recordModelUse writes app's active model to dir/apps/<app>.json, so other
// apps can say "also used by ..." before deleting a shared model.
func recordModelUse(dir, app, model string) error {
	if dir == "" || app == "" {
		return nil
	}
	path := filepath.Join(dir, "apps", app+".json")
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	raw, err := json.Marshal(modelUse{App: app, Model: model, UpdatedAt: time.Now().UTC()})
	if err != nil {
		return err
	}
	file, err := createPartFile(path)
	if err != nil {
		return err
	}
	_, writeErr := file.Write(raw)
	closeErr := file.Close()
	if err := errors.Join(writeErr, closeErr); err != nil {
		os.Remove(file.Name())
		return err
	}
	return os.Rename(file.Name(), path)
}

// otherModelUsers names the other apps whose active model is model, sorted.
func otherModelUsers(dir, app, model string) []string {
	matches, _ := filepath.Glob(filepath.Join(dir, "apps", "*.json"))
	var users []string
	for _, match := range matches {
		raw, err := os.ReadFile(match)
		if err != nil {
			continue
		}
		var use modelUse
		if json.Unmarshal(raw, &use) != nil || use.App == app || use.Model != model {
			continue
		}
		if time.Since(use.UpdatedAt) > staleModelUse {
			continue
		}
		users = append(users, use.App)
	}
	slices.Sort(users)
	return users
}

// sweepPartFiles deletes temporary .part files (see createPartFile) left by a
// download or extraction that crashed. Only old ones: a young one may belong
// to another app writing right now.
func sweepPartFiles(dir string, olderThan time.Duration) {
	_ = filepath.WalkDir(dir, func(path string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() || !strings.HasSuffix(path, ".part") {
			return nil
		}
		if info, infoErr := entry.Info(); infoErr == nil && time.Since(info.ModTime()) > olderThan {
			_ = os.Remove(path)
		}
		return nil
	})
}
