package admin

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
)

// maxCell is how much of a long text the table shows.
const maxCell = 1000

// secretName matches columns that are never sent to the browser.
var secretName = regexp.MustCompile(`(?i)password|token|secret|private_?key`)

func isSecret(table, column string) bool {
	return secretName.MatchString(column) ||
		(table == "apikey" && column == "key") || (table == "verification" && column == "value")
}

// binarySize is the length of a bytea value, which Postgres writes in JSON as
// \x followed by two characters per byte.
func binarySize(value any) string {
	text, _ := value.(string)
	return fmt.Sprintf("<binary %d bytes>", len(strings.TrimPrefix(text, `\x`))/2)
}

// cell is a value as the table shows it: short, and with secrets hidden.
func cell(table string, column Column, value any) any {
	switch {
	case value == nil:
		return nil
	case isSecret(table, column.Name):
		return "••••••"
	case column.Type == "bytea":
		return binarySize(value)
	}
	text, isText := plain(value).(string)
	if !isText {
		return value
	}
	// Count characters, not bytes, so a cut never splits one in half.
	if characters := []rune(text); len(characters) > maxCell {
		return fmt.Sprintf("%s… (%d chars)", string(characters[:maxCell]), len(characters))
	}
	return text
}

// field is a value as an opened row shows it, whole, and what kind it is.
func field(table string, column Column, value any) (any, string) {
	switch {
	case isSecret(table, column.Name):
		return nil, "secret"
	case value == nil:
		return nil, "value"
	case column.Type == "bytea":
		return binarySize(value), "binary"
	}
	if flag, ok := value.(bool); ok {
		return fmt.Sprint(flag), "value"
	}
	return plain(value), "value"
}

// plain turns a nested JSON value back into its text, which is also the form an
// edit is sent in. Text, numbers and booleans stay as they are.
func plain(value any) any {
	switch value.(type) {
	case map[string]any, []any:
		encoded, err := json.Marshal(value)
		if err != nil {
			return nil
		}
		return string(encoded)
	}
	return value
}
