package mcpserver

import (
	"context"
	"log/slog"
	"net"
	"os"
	"path/filepath"
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func newTestService(t *testing.T, settingsPath, addr string) *Service {
	t.Helper()
	service := NewService(Deps{Store: newTestStore(t), Log: slog.New(slog.DiscardHandler)}, settingsPath)
	service.addr = addr
	if err := service.ServiceStartup(context.Background(), application.ServiceOptions{}); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = service.ServiceShutdown() })
	return service
}

func TestServerIsOnUntilTurnedOff(t *testing.T) {
	t.Setenv(EnableEnvVar, "")
	path, addr := filepath.Join(t.TempDir(), "CraVfted", "mcp.json"), freeAddr(t)
	service := newTestService(t, path, addr)
	if status := service.Status(); !status.Running || !appListening(addr) {
		t.Fatalf("a fresh install serves MCP: %+v", status)
	}
	if status, err := service.SetEnabled(false); err != nil || status.Running || appListening(addr) {
		t.Fatalf("off: %+v %v", status, err)
	}
	// The next launch remembers.
	next := newTestService(t, path, addr)
	if status := next.Status(); status.Enabled || status.Running {
		t.Fatalf("relaunch: %+v", status)
	}
	if status, err := next.SetEnabled(true); err != nil || !status.Running || !appListening(addr) {
		t.Fatalf("on again: %+v %v", status, err)
	}
}

func TestEnvironmentWinsOverTheSwitch(t *testing.T) {
	t.Setenv(EnableEnvVar, "0")
	service := newTestService(t, filepath.Join(t.TempDir(), "mcp.json"), freeAddr(t))
	if status, err := service.SetEnabled(true); err == nil || status.Running || !status.Forced {
		t.Fatalf("CRAVFTED_MCP=0 was ignored: %+v %v", status, err)
	}
}

func TestABusyPortIsReported(t *testing.T) {
	t.Setenv(EnableEnvVar, "")
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	service := newTestService(t, filepath.Join(t.TempDir(), "mcp.json"), listener.Addr().String())
	if status := service.Status(); !status.Enabled || status.Running || status.Error == "" {
		t.Fatalf("busy port: %+v", status)
	}
}

func TestCommandOutlivesAnAppImageMount(t *testing.T) {
	self, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("APPIMAGE", "/home/me/Cravfted.AppImage")
	t.Setenv("APPDIR", filepath.Dir(self))
	if got := commandPath(); got != "/home/me/Cravfted.AppImage" {
		t.Fatalf("inside its AppImage: %s", got)
	}
	// Another app's AppImage opened the terminal this one was started from.
	t.Setenv("APPDIR", "/tmp/.mount_other")
	if got := commandPath(); got != self {
		t.Fatalf("not in an AppImage: %s", got)
	}
}
