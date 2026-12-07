//go:build linux

package auth

import (
	"context"
	"os/exec"
	"strings"
	"time"
)

// schemeRegistered asks xdg-mime whether any .desktop entry handles the
// scheme. Unpackaged builds (wails3 dev, go build) have none. If xdg-mime is
// missing we cannot tell, so we report false and use loopback.
func schemeRegistered(scheme string) bool {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	out, err := exec.CommandContext(ctx, "xdg-mime", "query", "default", "x-scheme-handler/"+scheme).Output()
	return err == nil && strings.TrimSpace(string(out)) != ""
}
