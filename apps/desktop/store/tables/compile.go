package tables

import (
	"fmt"
	"regexp"
	"strings"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// es.Query is the plain-data query the frontend sends (see query-spec.ts).
// es compiles it for JSON tables with json_extract; here fields resolve to
// real columns, so SQLite can use the tables' indexes. A dotted path
// ("layout.sections.0.key") reaches inside a JSON column.

const maxFilterNodes = 256

var pathSegment = regexp.MustCompile(`^(?:[A-Za-z_$][A-Za-z0-9_$]*|[0-9]+)$`)

type compiler struct {
	table *Table
	args  []any
	nodes int
}

// field resolves a payload path to a SQL expression.
func (c *compiler) field(path string) (string, error) {
	// strings.Cut splits at the first "."; found is false when there is none.
	head, rest, found := strings.Cut(path, ".")
	column, ok := c.table.byField[head]
	if !ok {
		return "", fmt.Errorf("%w: unknown field %q in %s", es.ErrBadQuery, head, c.table.collection)
	}
	if !found {
		return quote(column.Column), nil
	}
	if column.Kind != KindJSON {
		return "", fmt.Errorf("%w: %q is not a JSON field", es.ErrBadQuery, head)
	}
	var jsonPath strings.Builder
	jsonPath.WriteString("$")
	for _, segment := range strings.Split(rest, ".") {
		if !pathSegment.MatchString(segment) {
			return "", fmt.Errorf("%w: invalid field %q", es.ErrBadQuery, path)
		}
		if segment[0] >= '0' && segment[0] <= '9' {
			jsonPath.WriteString("[" + segment + "]")
		} else {
			jsonPath.WriteString("." + segment)
		}
	}
	c.args = append(c.args, jsonPath.String())
	return "json_extract(" + quote(column.Column) + ", ?)", nil
}

// bind adds a value; booleans become 1/0, matching how they are stored.
func (c *compiler) bind(value any) string {
	if flag, ok := value.(bool); ok {
		value = 0
		if flag {
			value = 1
		}
	}
	c.args = append(c.args, value)
	return "?"
}

func (c *compiler) filter(node es.Filter) (string, error) {
	c.nodes++
	if c.nodes > maxFilterNodes {
		return "", fmt.Errorf("%w: more than %d filter nodes", es.ErrBadQuery, maxFilterNodes)
	}
	switch {
	case len(node.And) > 0:
		return c.group(node.And, " AND ")
	case len(node.Or) > 0:
		return c.group(node.Or, " OR ")
	case node.Not != nil:
		inner, err := c.filter(*node.Not)
		return "NOT (" + inner + ")", err
	}
	column, err := c.field(node.Field)
	if err != nil {
		return "", err
	}
	switch node.Op {
	case es.OpEq:
		if node.Value == nil {
			return column + " IS NULL", nil
		}
		return column + " = " + c.bind(node.Value), nil
	case es.OpNeq:
		return column + " IS NOT " + c.bind(node.Value), nil
	case es.OpGt:
		return column + " > " + c.bind(node.Value), nil
	case es.OpGte:
		return column + " >= " + c.bind(node.Value), nil
	case es.OpLt:
		return column + " < " + c.bind(node.Value), nil
	case es.OpLte:
		return column + " <= " + c.bind(node.Value), nil
	case es.OpIn:
		values, ok := node.Value.([]any)
		if !ok {
			return "", fmt.Errorf("%w: in needs a list for %q", es.ErrBadQuery, node.Field)
		}
		if len(values) == 0 {
			return "0", nil
		}
		marks := make([]string, len(values))
		for index, value := range values {
			marks[index] = c.bind(value)
		}
		return column + " IN (" + strings.Join(marks, ", ") + ")", nil
	case es.OpLike, es.OpILike:
		pattern, ok := node.Value.(string)
		if !ok {
			return "", fmt.Errorf("%w: %s needs a string for %q", es.ErrBadQuery, node.Op, node.Field)
		}
		if node.Op == es.OpILike {
			return "lower(" + column + ") LIKE lower(" + c.bind(pattern) + ")", nil
		}
		return column + " GLOB " + c.bind(likeToGlob(pattern)), nil
	case es.OpIsNull:
		if want, _ := node.Value.(bool); want || node.Value == nil {
			return column + " IS NULL", nil
		}
		return column + " IS NOT NULL", nil
	default:
		return "", fmt.Errorf("%w: unknown operator %q", es.ErrBadQuery, node.Op)
	}
}

func (c *compiler) group(nodes []es.Filter, joiner string) (string, error) {
	parts := make([]string, 0, len(nodes))
	for _, node := range nodes {
		part, err := c.filter(node)
		if err != nil {
			return "", err
		}
		parts = append(parts, "("+part+")")
	}
	return strings.Join(parts, joiner), nil
}

// likeToGlob turns a LIKE pattern into GLOB, SQLite's case-sensitive match.
func likeToGlob(pattern string) string {
	var glob strings.Builder
	for _, char := range pattern {
		switch char {
		case '%':
			glob.WriteRune('*')
		case '_':
			glob.WriteRune('?')
		case '*', '?', '[', ']':
			glob.WriteString("[" + string(char) + "]")
		default:
			glob.WriteRune(char)
		}
	}
	return glob.String()
}
