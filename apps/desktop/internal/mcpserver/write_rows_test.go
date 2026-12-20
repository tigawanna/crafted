package mcpserver

import (
	"testing"
)

func insertOp(collection string, row map[string]any) map[string]any {
	return map[string]any{"type": "insert", "collection": collection, "row": row}
}

func ops(list ...map[string]any) map[string]any {
	return map[string]any{"ops": list}
}

// validJob is a job row as an agent would send it: no app-owned fields.
func validJob() map[string]any {
	return map[string]any{"company": "Acme", "title": "Go Engineer", "description": "Go.", "url": "", "location": "Remote", "status": "saved", "notes": ""}
}

func TestWriteRowsGarbageIsRefused(t *testing.T) {
	st := newTestStore(t)
	session := connect(t, Deps{Store: st})
	with := func(field string, value any) map[string]any {
		row := validJob()
		row[field] = value
		return row
	}
	without := func(field string) map[string]any {
		row := validJob()
		delete(row, field)
		return row
	}
	cases := []struct {
		name string
		args map[string]any
		want string
	}{
		{"unknown collection", ops(insertOp("jobz", validJob())), "unknown collection"},
		{"unknown field", ops(insertOp("job", with("salary", 5))), `no field "salary"`},
		{"app-owned field", ops(insertOp("job", with("createdAt", 1))), "set by the app"},
		{"owner can't be set", ops(insertOp("job", with("userId", "someone"))), "set by the app"},
		{"wrong type", ops(insertOp("job", with("title", 42))), "schema"},
		{"not in enum", ops(insertOp("job", with("status", "hired"))), "schema"},
		{"missing required", ops(insertOp("job", without("company"))), "schema"},
		{"id not a uuid", ops(insertOp("job", with("id", "job-1"))), "not a UUID"},
		{"bad op type", ops(map[string]any{"type": "upsert", "collection": "job", "row": validJob()}), "insert, update or delete"},
		{"update a missing row", ops(map[string]any{"type": "update", "collection": "job", "key": "nope", "row": map[string]any{"title": "x"}}), "no row"},
		{"delete a missing row", ops(map[string]any{"type": "delete", "collection": "job", "key": "nope"}), "no row"},
		{"read-only collection", ops(insertOp("settings", map[string]any{"theme": "dark"})), "read-only"},
		{"dangling reference", ops(insertOp("resumeExperienceBullet", map[string]any{"experienceId": "nope", "text": "x", "sortOrder": 0})), "no resumeExperience"},
		{"no ops", ops(), "between 1 and"},
	}
	for _, tc := range cases {
		// t.Run makes each case its own subtest, named in the output.
		t.Run(tc.name, func(t *testing.T) {
			mustRefuse(t, session, "write_rows", tc.args, tc.want)
		})
	}
	if n := count(t, st, "job") + count(t, st, "resumeExperienceBullet"); n != 0 {
		t.Fatalf("refused calls wrote %d rows", n)
	}
}

func TestWriteRowsIsAllOrNothing(t *testing.T) {
	st := newTestStore(t)
	session := connect(t, Deps{Store: st})
	bad := validJob()
	bad["status"] = "hired"
	mustRefuse(t, session, "write_rows", ops(insertOp("job", validJob()), insertOp("job", bad)), "op 2")
	if n := count(t, st, "job"); n != 0 {
		t.Fatalf("a refused batch wrote %d rows", n)
	}
}

func TestWriteRowsLinksRowsInOneCall(t *testing.T) {
	st := newTestStore(t)
	session := connect(t, Deps{Store: st})
	experienceID := "01940000-0000-7000-8000-000000000001"
	out := mustCall(t, session, "write_rows", ops(
		map[string]any{"type": "insert", "collection": "resumeExperience", "key": experienceID, "row": map[string]any{
			"company": "Acme", "role": "Engineer", "startDate": "2020", "endDate": "2023", "location": "Remote", "sortOrder": 0,
		}},
		insertOp("resumeExperienceBullet", map[string]any{"experienceId": experienceID, "text": "Shipped the thing", "sortOrder": 0}),
	))
	if len(out["written"].([]any)) != 2 || count(t, st, "resumeExperienceBullet") != 1 {
		t.Fatalf("got %v", out)
	}
	row, err := st.Get("resumeExperience", experienceID)
	if err != nil || row == nil {
		t.Fatalf("experience not stored: %v", err)
	}
	if row["searchableText"] != "Acme Engineer Remote" || row["createdAt"] == nil {
		t.Fatalf("app-owned fields not filled: %v", row)
	}

	mustCall(t, session, "write_rows", ops(map[string]any{"type": "update", "collection": "resumeExperience", "key": experienceID, "row": map[string]any{"role": "Lead"}}))
	row, _ = st.Get("resumeExperience", experienceID)
	if row["role"] != "Lead" || row["searchableText"] != "Acme Lead Remote" {
		t.Fatalf("update not merged: %v", row)
	}
	mustRefuse(t, session, "write_rows", ops(map[string]any{"type": "update", "collection": "resumeExperience", "key": experienceID, "row": map[string]any{"sortOrder": "first"}}), "schema")
}
