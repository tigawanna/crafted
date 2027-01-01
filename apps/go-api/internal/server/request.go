package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
)

// maxBody matches Nest. Clients split a batch in half when they get a 413.
const maxBody = 1 << 20 // 1 MiB

// readBody decodes the JSON body into a new T. T is a type parameter: the
// caller picks the type, as in readBody[renameInput](w, r), and gets that type
// back with no casting.
func readBody[T any](w http.ResponseWriter, r *http.Request) (T, error) {
	var body T
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBody))
	err := decoder.Decode(&body)
	if err == nil {
		// Decode stops after the first value. Whatever follows it would be
		// ignored without a word, so insist on reaching the end.
		if _, err = decoder.Token(); errors.Is(err, io.EOF) {
			return body, nil
		}
	}
	// errors.As needs a pointer to a variable of the type it looks for.
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		return body, &problem.Error{Status: http.StatusRequestEntityTooLarge, Message: "Request entity too large"}
	}
	return body, problem.BadRequest("The body is not the JSON this route expects")
}

// text trims a required value and checks its length in characters, not bytes.
func text(name, value string, max int) (string, error) {
	value = strings.TrimSpace(value)
	if length := utf8.RuneCountInString(value); length < 1 || length > max {
		return "", problem.BadRequest(fmt.Sprintf("%s must be 1 to %d characters", name, max))
	}
	return value, nil
}

// whole reads a whole number from the query string.
func whole(query url.Values, name string, fallback, min, max int) (int, error) {
	raw := query.Get(name)
	if raw == "" {
		return fallback, nil
	}
	value, err := strconv.Atoi(raw)
	if err != nil || value < min || value > max {
		return 0, problem.BadRequest(fmt.Sprintf("%s must be a whole number from %d to %d", name, min, max))
	}
	return value, nil
}

// choice reads a value that must be one of a fixed list; "" when it is absent.
func choice(query url.Values, name string, allowed ...string) (string, error) {
	raw := query.Get(name)
	if raw == "" {
		return "", nil
	}
	for _, option := range allowed {
		if raw == option {
			return raw, nil
		}
	}
	return "", problem.BadRequest(fmt.Sprintf("%s must be one of %s", name, strings.Join(allowed, ", ")))
}
