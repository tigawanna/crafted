package updater

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strings"
)

// releaseTagPrefix is how CraVfted's release tags start: desktop-v0.2.0. The
// repository is a monorepo, so a bare v0.2.0 would not say which app it is.
const releaseTagPrefix = "desktop-v"

// maxReleaseJSONBytes bounds how much of a releases API response we buffer.
const maxReleaseJSONBytes = 4 << 20

// tagPrefixTransport makes desktop-v0.2.0 look like v0.2.0 to the Wails GitHub
// provider, which compares tags as semver after stripping only a leading "v".
// Without this, "desktop-v0.2.0" is never newer than anything and the app
// would never update.
//
// It is an http.RoundTripper: the one-method interface (RoundTrip) that an
// http.Client calls to send each request. Go interfaces are implicit, so this
// type satisfies it just by having the method, with no "implements" keyword.
// We hand the provider an http.Client built on it (see newGitHubClient), and
// it rewrites only the "tag_name" fields of releases API responses. Asset
// downloads pass through untouched, so the bytes being verified are GitHub's.
type tagPrefixTransport struct {
	next http.RoundTripper
}

func newGitHubClient(next http.RoundTripper) *http.Client {
	return &http.Client{Transport: tagPrefixTransport{next: next}}
}

func (t tagPrefixTransport) RoundTrip(request *http.Request) (*http.Response, error) {
	response, err := t.next.RoundTrip(request)
	if err != nil || response.StatusCode != http.StatusOK || !isReleasesAPI(request) {
		return response, err
	}
	// defer runs when RoundTrip returns, whichever return that is, so the
	// original body is always closed after we have read it.
	defer response.Body.Close()
	body, err := io.ReadAll(io.LimitReader(response.Body, maxReleaseJSONBytes))
	if err != nil {
		return nil, err
	}
	rewritten, err := rewriteTagNames(body)
	if err != nil {
		return nil, err
	}
	// Swap in the rewritten JSON. io.NopCloser adds a no-op Close so a
	// bytes.Reader can stand in for the network body the caller will close.
	response.Body = io.NopCloser(bytes.NewReader(rewritten))
	response.ContentLength = int64(len(rewritten))
	response.Header.Del("Content-Length")
	return response, nil
}

// isReleasesAPI matches /repos/{owner}/{repo}/releases and .../releases/latest
// on the API host, not asset downloads (github.com/.../releases/download/...).
func isReleasesAPI(request *http.Request) bool {
	path := request.URL.Path
	return strings.HasPrefix(path, "/repos/") &&
		(strings.HasSuffix(path, "/releases") || strings.HasSuffix(path, "/releases/latest"))
}

// rewriteTagNames handles both shapes: one release object (/releases/latest)
// or a list of them (/releases). Each release is decoded into a
// map[string]json.RawMessage so every field we do not touch is copied back
// byte for byte.
func rewriteTagNames(body []byte) ([]byte, error) {
	trimmed := bytes.TrimSpace(body)
	if len(trimmed) > 0 && trimmed[0] == '[' {
		var list []map[string]json.RawMessage
		if err := json.Unmarshal(trimmed, &list); err != nil {
			return nil, err
		}
		for _, release := range list {
			if err := rewriteTagName(release); err != nil {
				return nil, err
			}
		}
		return json.Marshal(list)
	}
	var release map[string]json.RawMessage
	if err := json.Unmarshal(trimmed, &release); err != nil {
		return nil, err
	}
	if err := rewriteTagName(release); err != nil {
		return nil, err
	}
	return json.Marshal(release)
}

// rewriteTagName edits the map in place: maps are reference types in Go, so
// the caller sees the change without a pointer.
func rewriteTagName(release map[string]json.RawMessage) error {
	// The "comma ok" form tells a missing key apart from an empty value.
	raw, ok := release["tag_name"]
	if !ok {
		return nil
	}
	var tag string
	if err := json.Unmarshal(raw, &tag); err != nil {
		return err
	}
	if !strings.HasPrefix(tag, releaseTagPrefix) {
		return nil
	}
	encoded, err := json.Marshal("v" + strings.TrimPrefix(tag, releaseTagPrefix))
	if err != nil {
		return err
	}
	release["tag_name"] = encoded
	return nil
}
