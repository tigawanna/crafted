package resumes

import (
	"slices"
	"testing"
)

type step struct {
	event, key string
	want       bool
}

// A table-driven test: each entry is one case, and t.Run names it in the output.
func TestSlots(t *testing.T) {
	tests := []struct {
		name  string
		live  []string
		limit int
		steps []step
	}{
		{"new resume under the limit", []string{"a"}, 2, []step{{"insert", "b", true}, {"insert", "c", false}}},
		{"editing is always free", []string{"a", "b"}, 2, []step{{"update", "a", true}, {"insert", "b", true}}},
		{"an update cannot smuggle in a new resume", []string{"a"}, 1, []step{{"update", "b", false}}},
		{"deleting frees a credit", []string{"a"}, 1, []step{{"delete", "a", true}, {"insert", "b", true}}},
		{"restoring a deleted resume needs a credit", []string{"b"}, 1, []step{{"insert", "a", false}}},
		{"deleting an unknown resume frees nothing", []string{"a"}, 1, []step{{"delete", "x", true}, {"insert", "b", false}}},
		{"after moving to a smaller plan", []string{"a", "b", "c"}, 2, []step{
			{"update", "c", true}, {"insert", "d", false}, {"delete", "a", true}, {"insert", "d", false}, {"delete", "b", true}, {"insert", "d", true},
		}},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			slots := NewSlots(slices.Clone(test.live), test.limit)
			for i, s := range test.steps {
				if got := slots.Allow(s.event, s.key); got != s.want {
					t.Fatalf("step %d, %s %s: got %v, want %v", i, s.event, s.key, got, s.want)
				}
			}
		})
	}
}

func TestLimitFor(t *testing.T) {
	pro, max, unknown := "pro", "max", "gift"
	for _, test := range []struct {
		tier *string
		want int
	}{{nil, 20}, {&pro, 20}, {&max, 40}, {&unknown, 20}} {
		if got := LimitFor(test.tier); got != test.want {
			t.Errorf("got %d, want %d", got, test.want)
		}
	}
}
