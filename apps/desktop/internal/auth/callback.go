package auth

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
)

const callbackPath = "/auth/callback"

// callbackResult is what the browser hands back, by deep link or loopback.
type callbackResult struct {
	Code  string
	State string
}

// parseCallback reads code and state from a callback URL, and only for the
// redirect this attempt registered: a URL for another redirect is ignored.
func parseCallback(raw, redirectURI string) (callbackResult, error) {
	base, query, _ := strings.Cut(raw, "?")
	if base != redirectURI {
		return callbackResult{}, errors.New("callback does not match the pending redirect")
	}
	values, err := url.ParseQuery(query)
	if err != nil {
		return callbackResult{}, fmt.Errorf("callback query: %w", err)
	}
	result := callbackResult{Code: values.Get("code"), State: values.Get("state")}
	if result.Code == "" || result.State == "" {
		return callbackResult{}, errors.New("callback is missing code or state")
	}
	return result, nil
}

// loopback is a one-shot RFC 8252 listener on 127.0.0.1 with a random port.
// It is the fallback wherever the custom scheme is not registered or flaky.
type loopback struct {
	server   *http.Server
	redirect string
	results  chan callbackResult
	once     sync.Once
}

func startLoopback() (*loopback, error) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return nil, fmt.Errorf("loopback listen: %w", err)
	}
	port := listener.Addr().(*net.TCPAddr).Port
	l := &loopback{
		redirect: fmt.Sprintf("http://127.0.0.1:%d%s", port, callbackPath),
		results:  make(chan callbackResult, 1),
	}
	mux := http.NewServeMux()
	mux.HandleFunc(callbackPath, l.handle)
	l.server = &http.Server{Handler: mux}
	go func() { _ = l.server.Serve(listener) }()
	return l, nil
}

func (l *loopback) handle(w http.ResponseWriter, r *http.Request) {
	result, err := parseCallback(l.redirect+"?"+r.URL.RawQuery, l.redirect)
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	if err != nil {
		w.WriteHeader(http.StatusBadRequest)
		_, _ = w.Write([]byte(callbackPage("This sign-in link is not valid. Start again from the app.")))
		return
	}
	l.once.Do(func() { l.results <- result })
	_, _ = w.Write([]byte(callbackPage("Signed in. You can close this tab and return to the app.")))
}

// Wait blocks until the browser calls back or ctx ends.
func (l *loopback) Wait(ctx context.Context) (callbackResult, error) {
	select {
	case result := <-l.results:
		return result, nil
	case <-ctx.Done():
		return callbackResult{}, ctx.Err()
	}
}

func (l *loopback) Close() {
	_ = l.server.Close()
}

func callbackPage(message string) string {
	return `<!doctype html><meta charset="utf-8"><title>CraVfted</title>` +
		`<body style="font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0">` +
		`<p>` + message + `</p></body>`
}
