package server

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/tigawanna/crafted/apps/go-api/internal/testdb"
)

// Every admin route, asked by nobody and by an ordinary paying user.
func TestAdminRoutesRefuseOthers(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "ann", "pro")
	for _, route := range (&Server{}).routes() {
		method, path, _ := strings.Cut(route.pattern, " ")
		if route.admin == nil {
			if strings.HasPrefix(path, "/api/admin/") {
				t.Errorf("%s does not ask for an admin", route.pattern)
			}
			continue
		}
		a.expect(401, "Unauthorized")(a.call(method, path, "", "{}"))
		a.expect(403, "Admin access required")(a.call(method, path, "ann", "{}"))
	}
}

func TestAdminWaitlist(t *testing.T) {
	a := newAPI(t)
	makeAdmin(t, a, "boss")
	testdb.AddUser(t, a.db, "ann", "")
	run(t, a, `INSERT INTO waitlist_entry (id, email, name, source, consent_at, user_id, status, created_at) VALUES
		('1', 'ann@example.test', '=cmd()', 'landing', now(), 'ann', 'joined', now()),
		('2', 'x_y@example.test', 'Say "hi"', 'landing', now(), NULL, 'joined', now() - interval '1 day'),
		('3', 'gone@example.test', NULL, 'landing', now(), NULL, 'removed', now() - interval '2 days')`)
	const base = "/api/admin/waitlist"

	a.expect(200, `{"joined":2,"linked":1,"removed":1}`)(a.call("GET", base+"/stats", "boss", ""))
	a.expect(200, `"perPage":1,"total":3,"totalPages":3`)(a.call("GET", base+"?perPage=1", "boss", ""))
	a.expect(200, `"userEmail":"ann@example.test"`)(a.call("GET", base+"?hasAccount=true", "boss", ""))
	a.expect(200, `"total":2`)(a.call("GET", base+"?hasAccount=false", "boss", ""))
	a.expect(200, `"total":1`)(a.call("GET", base+"?q=_", "boss", "")) // _ is not a wildcard
	a.expect(200, `"total":1`)(a.call("GET", base+"?status=removed", "boss", ""))
	a.expect(400, "status")(a.call("GET", base+"?status=x", "boss", ""))

	status, csv := a.call("GET", base+"/export", "boss", "")
	a.expect(200, "gone@example.test,,removed")(status, csv)
	a.expect(200, `x_y@example.test,"Say ""hi""",joined`)(status, csv)
	a.expect(200, "ann@example.test,'=cmd(),joined")(status, csv) // not a formula

	a.expect(200, `"notes":"vip"`)(a.call("PATCH", base+"/entries/2", "boss", `{"notes":"vip","userId":"ann"}`))
	a.expect(200, `"userId":"ann","status":"removed"`)(a.call("PATCH", base+"/entries/2", "boss", `{"status":"removed"}`))
	a.expect(200, `"userId":null`)(a.call("PATCH", base+"/entries/2", "boss", `{"userId":null}`))
	a.expect(404, "User not found")(a.call("PATCH", base+"/entries/2", "boss", `{"userId":"nobody"}`))
	a.expect(404, "Waitlist entry not found")(a.call("PATCH", base+"/entries/9", "boss", `{"notes":"x"}`))
	a.expect(400, "status")(a.call("PATCH", base+"/entries/2", "boss", `{"status":"x"}`))
}

func TestAdminWallet(t *testing.T) {
	a := newAPI(t)
	makeAdmin(t, a, "boss")
	testdb.AddUser(t, a.db, "ann", "")
	const base = "/api/admin/credits/ann"
	a.expect(200, `"monthlyBalance":0`)(a.call("GET", base, "boss", ""))
	a.expect(404, "User not found")(a.call("GET", "/api/admin/credits/nobody", "boss", ""))
	a.expect(200, `"bonusBalance":5`)(a.call("POST", base+"/grants", "boss", `{"amount":5,"reason":"thanks"}`))
	if claims := a.firebase.claims["firebase-ann"]; !strings.Contains(claims, `"creditsAvailable":true`) {
		t.Errorf("claims were not updated: %s", claims)
	}
	a.expect(400, "negative")(a.call("PATCH", base, "boss", `{"bucket":"bonus","amount":-6,"reason":"oops"}`))
	a.expect(200, `"bonusBalance":1`)(a.call("PATCH", base, "boss", `{"bucket":"bonus","amount":-4,"reason":"oops"}`))
	a.expect(200, `"createdByUserId":"boss"`)(a.call("GET", base+"/ledger", "boss", ""))
	a.expect(200, `"total":2`)(a.call("GET", base+"/ledger", "boss", "")) // the refused one left nothing
	for _, bad := range []string{`{"amount":0,"reason":"x"}`, `{"amount":10001,"reason":"x"}`, `{"amount":1,"reason":" "}`, `{"amount":1.5,"reason":"x"}`} {
		a.expect(400, "")(a.call("POST", base+"/grants", "boss", bad))
	}
	a.expect(400, "bucket")(a.call("PATCH", base, "boss", `{"bucket":"gold","amount":1,"reason":"x"}`))
	run(t, a, `UPDATE "user" SET banned = true WHERE id = 'ann'`)
	a.expect(400, "User is banned")(a.call("POST", base+"/grants", "boss", `{"amount":5,"reason":"x"}`))
}

func TestAdminUsersAndEvents(t *testing.T) {
	a := newAPI(t)
	makeAdmin(t, a, "boss")
	testdb.AddUser(t, a.db, "ann", "pro")
	a.expect(200, "confirmed")(a.call("POST", "/api/sync/events", "ann", "["+resumeEvent("e1", "r1")+","+resumeEvent("e2", "r2")+"]"))
	run(t, a, `UPDATE sync_event SET projected_at = to_timestamp(1.5) WHERE event_id = 'e1'`)

	a.expect(200, `"events":2,"resumes":0`)(a.call("GET", "/api/admin/users", "boss", ""))
	const base = "/api/admin/events"
	a.expect(200, `"total":2,"unprojected":1`)(a.call("GET", base+"?sort=seq-desc&page=0&pageSize=1", "boss", ""))
	a.expect(200, `"projectedAt":1500`)(a.call("GET", base+"?sort=when-asc&applied=yes", "boss", ""))
	a.expect(200, `"total":1`)(a.call("GET", base+"?sort=user-asc&applied=no&type=insert&q=R2&collectionId=resume&userId=ann", "boss", ""))
	a.expect(200, `"total":0`)(a.call("GET", base+"?sort=seq-asc&userId=boss", "boss", ""))
	a.expect(200, `"events":[]`)(a.call("GET", base+"?sort=seq-asc&page=9", "boss", ""))
	for _, bad := range []string{"", "?sort=payload-asc", "?sort=seq-asc%3Bdrop", "?sort=seq-asc&type=x", "?sort=seq-asc&pageSize=201"} {
		a.expect(400, "")(a.call("GET", base+bad, "boss", ""))
	}
	a.expect(200, `[{"collectionId":"resume","total":2,"unprojected":1}]`)(a.call("GET", base+"/collections?userId=ann", "boss", ""))
	a.expect(200, `"email":"ann@example.test","events":2,"unprojected":1,"lastEventAt":1`)(a.call("GET", base+"/users", "boss", ""))
}

func TestAdminSquash(t *testing.T) {
	a := newAPI(t)
	makeAdmin(t, a, "boss")
	testdb.AddUser(t, a.db, "ann", "pro")
	full := `{"id":"r1","createdAt":1,"updatedAt":1}`
	batch := strings.ReplaceAll("["+resumeEvent("e1", "r1")+","+resumeEvent("e2", "r1")+"]", `{"id":"r1"}`, full)
	a.expect(200, "confirmed")(a.call("POST", "/api/sync/events", "ann", batch))
	run(t, a, `UPDATE sync_event SET server_timestamp = now() - interval '2 days'`)
	const path = "/api/admin/event-log/squash"
	a.expect(200, `"removed":0`)(a.call("POST", path, "boss", `{}`)) // a week by default
	a.expect(200, `"removed":1`)(a.call("POST", path, "boss", `{"retentionMs":86400000,"dryRun":true}`))
	a.expect(200, `"users":1,"scanned":2,"removed":1,"reasons":{"superseded":1,"deleted":0}`)(a.call("POST", path, "boss", `{"retentionMs":86400000,"userId":"ann"}`))
	a.expect(400, "retentionMs")(a.call("POST", path, "boss", `{"retentionMs":-1}`))
	a.expect(200, `"e2"`)(a.call("GET", "/api/sync/events", "ann", ""))
}

func TestAdminTables(t *testing.T) {
	a := newAPI(t)
	makeAdmin(t, a, "boss")
	testdb.AddUser(t, a.db, "ann", "")
	const base = "/api/admin/tables"
	a.expect(200, `{"name":"user","rowCount":2,"columns":[{"name":"id","type":"TEXT","notNull":true,"primaryKey":true}`)(a.call("GET", base, "boss", ""))

	status, body := a.call("GET", base+"/user?q=ANN@&pageSize=5", "boss", "")
	a.expect(200, `"total":1`)(status, body)
	a.expect(200, `"email_verified":true`)(status, body)
	var page struct{ Rows []struct{ RowKey string } }
	if err := json.Unmarshal([]byte(body), &page); err != nil {
		t.Fatal(err)
	}
	row := base + "/user/rows/" + page.Rows[0].RowKey

	a.expect(200, `"mode":"direct"`)(a.call("GET", row, "boss", ""))
	a.expect(200, `{"mode":"direct","changed":2}`)(a.call("PATCH", row, "boss", `{"values":{"name":"New","banned":"true"}}`))
	a.expect(200, `"value":"New"`)(a.call("GET", row, "boss", ""))
	for body, message := range map[string]string{
		`{"values":{"id":"x"}}`:             "cannot be edited",
		`{"values":{"nope":"x"}}`:           "cannot be edited",
		`{"values":{"name":null}}`:          "cannot be empty",
		`{"values":{"banned":"perhaps"}}`:   "refused",
		`{"values":{}}`:                     "empty",
		`{"values":{"name\" = '';--":"x"}}`: "cannot be edited",
	} {
		a.expect(400, message)(a.call("PATCH", row, "boss", body))
	}

	a.expect(404, "Unknown table")(a.call("GET", base+"/nope", "boss", ""))
	a.expect(404, "Unknown table")(a.call("GET", base+"/user%22%3B--", "boss", ""))
	a.expect(404, "no longer exists")(a.call("GET", base+"/user/rows/zzz", "boss", ""))

	// Tables sync relies on can be looked at, not changed.
	run(t, a, `INSERT INTO resume (id, user_id, name) VALUES ('r1', 'ann', 'CV')`)
	const key = "WyJyMSJd" // ["r1"]
	a.expect(200, `"mode":"readonly"`)(a.call("GET", base+"/resume/rows/"+key, "boss", ""))
	a.expect(400, "read-only")(a.call("PATCH", base+"/resume/rows/"+key, "boss", `{"values":{"name":"x"}}`))
	a.expect(400, "read-only")(a.call("DELETE", base+"/sync_event/rows/"+key, "boss", ""))

	a.expect(200, `{"mode":"direct","deletedReferences":0}`)(a.call("DELETE", row, "boss", ""))
	a.expect(404, "no longer exists")(a.call("DELETE", row, "boss", ""))
}

func TestAdminTablesHideSecrets(t *testing.T) {
	a := newAPI(t)
	makeAdmin(t, a, "boss")
	run(t, a, `CREATE TABLE demo (a integer, b bigint, api_token text, bytes bytea, extra jsonb, long text, PRIMARY KEY (b, a));
		INSERT INTO demo VALUES (1, 9007199254740993, 'hush', '\x0102', '{"k":[1]}', repeat('é', 1001))`)
	status, body := a.call("GET", "/api/admin/tables/demo", "boss", "")
	for _, want := range []string{`"api_token":"••••••"`, `"bytes":"\u003cbinary 2 bytes\u003e"`, `"b":9007199254740993`, `"extra":"{\"k\":[1]}"`, "é… (1001 chars)"} {
		a.expect(200, want)(status, body)
	}
	a.expect(200, `"total":0`)(a.call("GET", "/api/admin/tables/demo?q=hush", "boss", ""))
	var page struct{ Rows []struct{ RowKey string } }
	if err := json.Unmarshal([]byte(body), &page); err != nil {
		t.Fatal(err)
	}
	row := "/api/admin/tables/demo/rows/" + page.Rows[0].RowKey
	status, body = a.call("GET", row, "boss", "")
	a.expect(200, `"value":null,"kind":"secret","editable":false`)(status, body)
	if strings.Contains(body, "hush") {
		t.Error("the secret is shown")
	}
	a.expect(400, "cannot be edited")(a.call("PATCH", row, "boss", `{"values":{"api_token":"x"}}`))
	a.expect(200, `"changed":1`)(a.call("PATCH", row, "boss", `{"values":{"extra":"{\"k\":2}"}}`))
	a.expect(200, `"changed":1`)(a.call("PATCH", row, "boss", `{"values":{"long":null}}`))
	a.expect(200, `{\"k\":2}`)(a.call("GET", row, "boss", ""))
}
