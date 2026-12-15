package auth

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// jsonClient posts JSON or forms and decodes JSON, with bounded reads.
type jsonClient struct {
	http *http.Client
}

func newJSONClient() *jsonClient {
	return &jsonClient{http: &http.Client{Timeout: 20 * time.Second}}
}

// httpError keeps the endpoint, status, and the server's machine-readable
// code (Nest `code`, Firebase `error.message`) plus a human message, so logs
// say what failed. The query string is dropped: it can carry the API key.
type httpError struct {
	Path    string
	Status  int
	Code    string
	Message string
}

func (e *httpError) Error() string {
	text := fmt.Sprintf("POST %s: http %d", e.Path, e.Status)
	if e.Code != "" {
		text += " " + e.Code
	}
	if e.Message != "" && e.Message != e.Code {
		text += ": " + e.Message
	}
	return text
}

func (c *jsonClient) postJSON(ctx context.Context, endpoint string, body any, out any) error {
	payload, err := json.Marshal(body)
	if err != nil {
		return err
	}
	return c.do(ctx, endpoint, "application/json", bytes.NewReader(payload), out)
}

func (c *jsonClient) postForm(ctx context.Context, endpoint string, form url.Values, out any) error {
	return c.do(ctx, endpoint, "application/x-www-form-urlencoded", strings.NewReader(form.Encode()), out)
}

func (c *jsonClient) do(ctx context.Context, endpoint, contentType string, body io.Reader, out any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, body)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("Accept", "application/json")
	res, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	data, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return err
	}
	if res.StatusCode < 200 || res.StatusCode > 299 {
		code, message := errorDetails(data)
		return &httpError{Path: req.URL.Path, Status: res.StatusCode, Code: code, Message: message}
	}
	return json.Unmarshal(data, out)
}

// errorDetails reads Nest (`{code, message}`) and Firebase
// (`{error: {message}}`) error bodies; anything else becomes a short snippet.
func errorDetails(data []byte) (code, message string) {
	var body struct {
		Code    string `json:"code"`
		Message any    `json:"message"`
		Error   any    `json:"error"`
	}
	if json.Unmarshal(data, &body) != nil {
		return "", snippet(string(data))
	}
	code = body.Code
	if text, ok := body.Message.(string); ok {
		message = text
	}
	switch value := body.Error.(type) {
	case string:
		if message == "" {
			message = value
		}
	case map[string]any:
		if text, ok := value["message"].(string); ok {
			if code == "" {
				code = text
			}
			if message == "" {
				message = text
			}
		}
	}
	return code, snippet(message)
}

func snippet(text string) string {
	text = strings.TrimSpace(text)
	if len(text) > 300 {
		return text[:300] + "…"
	}
	return text
}
