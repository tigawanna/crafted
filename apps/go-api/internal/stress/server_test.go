// Package stress floods the real server, built and started the way production
// runs it, over real network connections, and then checks the database. It has
// tests only. scripts/stress.sh runs them; a plain `go test` skips them.
package stress

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/testdb"
)

const project = "demo-stress"

// target is the running server, and the disposable database behind it.
type target struct {
	db     *dbx.DB
	url    string
	pid    int
	client *http.Client
}

// start builds the server and runs it as its own process, so that its memory is
// its own and a crash is a real crash.
func start(t *testing.T) target {
	t.Helper()
	if os.Getenv("STRESS") == "" {
		t.Skip("run scripts/stress.sh")
	}
	db, address := testdb.OpenURL(t)
	binary := filepath.Join(t.TempDir(), "go-api")
	if out, err := exec.Command("go", "build", "-o", binary, filepath.Join(testdb.RepoRoot(), "apps/go-api")).CombinedOutput(); err != nil {
		t.Fatalf("build: %v\n%s", err, out)
	}
	listener, err := net.Listen("tcp", "127.0.0.1:0") // port 0: the system picks a free one
	if err != nil {
		t.Fatal(err)
	}
	port := listener.Addr().(*net.TCPAddr).Port
	listener.Close()

	log, err := os.Create(filepath.Join(t.TempDir(), "server.log"))
	if err != nil {
		t.Fatal(err)
	}
	server := exec.Command(binary)
	// Env replaces the whole environment, so nothing from a real .env leaks in.
	server.Env = []string{
		"POSTGRES_URL=" + address, "PORT=" + strconv.Itoa(port), "FIREBASE_PROJECT_ID=" + project,
		// The emulator setting makes the server accept the unsigned tokens made
		// below. No emulator runs: nothing here needs to reach Firebase.
		"FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:1",
		// As on Cloud Run (infra/gcp/src/sync/sync-api.ts): one CPU, two database
		// connections.
		"POSTGRES_POOL_MAX=2", "GOMAXPROCS=1",
	}
	server.Stdout, server.Stderr = log, log
	if err := server.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		server.Process.Signal(syscall.SIGTERM)
		if err := server.Wait(); err != nil {
			t.Errorf("the server did not stop cleanly: %v", err)
		}
		if text, _ := os.ReadFile(log.Name()); strings.Contains(string(text), "panic") {
			t.Error("the server panicked; see the log above")
		}
	})
	s := target{db: db, url: fmt.Sprintf("http://127.0.0.1:%d", port), pid: server.Process.Pid, client: &http.Client{
		Timeout:   2 * time.Minute,
		Transport: &http.Transport{MaxIdleConnsPerHost: 200, DialContext: (&net.Dialer{Timeout: time.Minute}).DialContext},
	}}
	for range 100 {
		if status, _, _ := s.send("GET", "/ready", "", ""); status == http.StatusOK {
			return s
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatal("the server did not start")
	return s
}

// token is what the Auth Emulator would sign in a user with.
func token(user string) string {
	encode := func(value any) string {
		raw, _ := json.Marshal(value)
		return base64.RawURLEncoding.EncodeToString(raw)
	}
	now := time.Now().Unix()
	return encode(map[string]string{"alg": "none", "typ": "JWT"}) + "." + encode(map[string]any{
		"iss": "https://securetoken.google.com/" + project, "aud": project, "sub": "firebase-" + user,
		"iat": now, "exp": now + 3600, "email": user + "@example.test", "email_verified": true,
	}) + "."
}

func (s target) send(method, path, user, body string) (int, string, error) {
	return s.sendWithin(context.Background(), method, path, user, body)
}

func (s target) sendWithin(ctx context.Context, method, path, user, body string) (int, string, error) {
	request, err := http.NewRequestWithContext(ctx, method, s.url+path, strings.NewReader(body))
	if err != nil {
		return 0, "", err
	}
	if user != "" {
		request.Header.Set("Authorization", "Bearer "+token(user))
	}
	response, err := s.client.Do(request)
	if err != nil {
		return 0, "", err
	}
	defer response.Body.Close()
	answer, err := io.ReadAll(response.Body)
	return response.StatusCode, string(answer), err
}

// peakMemory is the most memory the server has held, in MB, from Linux.
func (s target) peakMemory() int {
	status, _ := os.ReadFile(fmt.Sprintf("/proc/%d/status", s.pid))
	for line := range strings.Lines(string(status)) {
		if fields := strings.Fields(line); len(fields) > 1 && fields[0] == "VmHWM:" {
			kb, _ := strconv.Atoi(fields[1])
			return kb / 1024
		}
	}
	return 0
}

// number runs a query that returns one number.
func (s target) number(t *testing.T, query string) (n int) {
	t.Helper()
	if err := s.db.NewQuery(query).Row(&n); err != nil {
		t.Fatal(err)
	}
	return n
}
