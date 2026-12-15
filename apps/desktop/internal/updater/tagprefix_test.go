package updater

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestRewriteTagNames(t *testing.T) {
	cases := []struct {
		name, body, want string
	}{
		{"latest release", `{"tag_name":"desktop-v0.2.0","name":"x"}`, "v0.2.0"},
		{"release list", `[{"tag_name":"desktop-v0.3.0-rc.1"}]`, "v0.3.0-rc.1"},
		{"other prefix left alone", `{"tag_name":"web-v1.0.0"}`, "web-v1.0.0"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			out, err := rewriteTagNames([]byte(tc.body))
			if err != nil {
				t.Fatal(err)
			}
			if got := firstTag(t, out); got != tc.want {
				t.Fatalf("tag_name = %q, want %q", got, tc.want)
			}
		})
	}
}

func TestTagPrefixTransportOnlyRewritesReleasesAPI(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"tag_name":"desktop-v0.2.0","assets":[]}`))
	}))
	t.Cleanup(server.Close)
	client := newGitHubClient(http.DefaultTransport)

	if got := firstTag(t, get(t, client, server.URL+"/repos/o/r/releases/latest")); got != "v0.2.0" {
		t.Fatalf("API tag_name = %q, want v0.2.0", got)
	}
	// An asset download must reach the caller byte for byte.
	if got := firstTag(t, get(t, client, server.URL+"/o/r/releases/download/desktop-v0.2.0/app")); got != "desktop-v0.2.0" {
		t.Fatalf("download was rewritten to %q", got)
	}
}

func get(t *testing.T, client *http.Client, url string) []byte {
	t.Helper()
	response, err := client.Get(url)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	body, err := io.ReadAll(response.Body)
	if err != nil {
		t.Fatal(err)
	}
	return body
}

func firstTag(t *testing.T, body []byte) string {
	t.Helper()
	text := strings.TrimSpace(string(body))
	if strings.HasPrefix(text, "[") {
		text = strings.TrimSuffix(strings.TrimPrefix(text, "["), "]")
	}
	var release struct {
		TagName string `json:"tag_name"`
	}
	if err := json.Unmarshal([]byte(text), &release); err != nil {
		t.Fatal(err)
	}
	return release.TagName
}
