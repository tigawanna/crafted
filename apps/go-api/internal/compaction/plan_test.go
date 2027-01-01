package compaction

import (
	"encoding/json"
	"os"
	"slices"
	"testing"
)

// The TypeScript version wrote these plans (packages/event-log,
// scripts/plan-fixtures.ts). This one deletes user data, so it has to agree on
// every single event.
func TestPlansMatchTypeScript(t *testing.T) {
	raw, err := os.ReadFile("testdata/plans.json")
	if err != nil {
		t.Fatal(err)
	}
	var file struct {
		Before int64
		Cases  []struct {
			Current    int64
			Events     []Event
			Remove     []int64
			Reasons    Reasons
			Through    int64
			Unanchored []int64
		}
	}
	if err := json.Unmarshal(raw, &file); err != nil {
		t.Fatal(err)
	}
	if len(file.Cases) < 150 {
		t.Fatalf("only %d cases", len(file.Cases))
	}
	for i, c := range file.Cases {
		remove, reasons := plan(c.Events, file.Before)
		if !slices.Equal(remove, c.Remove) || reasons != c.Reasons {
			t.Fatalf("case %d: removes %v %+v, want %v %+v", i, remove, reasons, c.Remove, c.Reasons)
		}
		if through := checkpoint(c.Events, file.Before, c.Current); through != c.Through {
			t.Fatalf("case %d: checkpoint %d, want %d", i, through, c.Through)
		}
		var first []int64
		for _, event := range unanchored(c.Events) {
			first = append(first, event.Seq)
		}
		if !slices.Equal(first, c.Unanchored) {
			t.Fatalf("case %d: unanchored %v, want %v", i, first, c.Unanchored)
		}
	}
}

func TestFromEnvDeletesOnlyWhenTold(t *testing.T) {
	for value, dryRun := range map[string]bool{"": true, "true": true, "no": true, "false": false} {
		options, err := FromEnv(func(name string) string {
			if name == "COMPACTION_DRY_RUN" {
				return value
			}
			return ""
		})
		if err != nil || options.DryRun != dryRun {
			t.Errorf("%q: dry run %v, %v", value, options.DryRun, err)
		}
	}
	if _, err := FromEnv(func(string) string { return "-1" }); err == nil {
		t.Error("accepted negative limits")
	}
}
