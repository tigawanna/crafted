package server

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/sync/internal/models"
	"github.com/tigawanna/crafted/apps/sync/internal/testdb"
)

func makeAdmin(t *testing.T, a api, id string) {
	t.Helper()
	testdb.AddUser(t, a.db, id, "pro")
	_, err := a.db.Update(models.User{}.TableName(), dbx.Params{models.UserCols.Role: "user,admin"}, dbx.HashExp{models.UserCols.ID: id}).Execute()
	if err != nil {
		t.Fatal(err)
	}
}

func resumeDocument(headline string) string {
	return fmt.Sprintf(`{"version":1,"meta":{"templateId":"classic"},"sectionOrder":["header"],
		"header":{"enabled":true,"fullName":"Ann","headline":%q,"email":"","location":"","links":[],"secret":"nested"},
		"summary":{"enabled":true,"text":"hi"},"experience":{"enabled":true,"items":[]},"education":{"enabled":true,"items":[]},
		"projects":{"enabled":true,"items":[]},"talks":{"enabled":false,"items":[]},"skills":{"enabled":true,"groups":[]},
		"notes":{"enabled":false,"label":"Notes","text":""},"privateNote":"do not share"}`, headline)
}

func publish(t *testing.T, a api, user, source, headline string) string {
	t.Helper()
	status, body := a.call("POST", "/api/public-resumes", user,
		fmt.Sprintf(`{"sourceResumeId":%q,"title":" CV ","document":%s}`, source, resumeDocument(headline)))
	a.expect(201, `"title":"CV"`)(status, body)
	var resume struct{ ID string }
	if err := json.Unmarshal([]byte(body), &resume); err != nil {
		t.Fatal(err)
	}
	return resume.ID
}

func TestPublicResumes(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "ann", "")
	testdb.AddUser(t, a.db, "ben", "")
	makeAdmin(t, a, "boss")
	const base = "/api/public-resumes"

	id := publish(t, a, "ann", "r1", "Baker")
	if again := publish(t, a, "ann", "r1", "Chef"); again != id {
		t.Fatalf("publishing again changed the link: %s, then %s", id, again)
	}

	// Anyone with the link sees it, and only fields the schema lists.
	status, body := a.call("GET", base+"/"+id, "", "")
	a.expect(200, `"headline":"Chef"`)(status, body)
	for _, hidden := range []string{"do not share", "nested", "ann@example.test", `"userId"`} {
		if strings.Contains(body, hidden) {
			t.Errorf("the public link shows %q: %s", hidden, body)
		}
	}
	a.expect(404, "Public résumé not found")(a.call("GET", base+"/nope", "", ""))

	// Ben cannot see, replace or remove Ann's copy through his own routes.
	a.expect(200, id)(a.call("GET", base+"/mine?sourceResumeId=r1", "ann", ""))
	a.expect(404, "")(a.call("GET", base+"/mine?sourceResumeId=r1", "ben", ""))
	a.expect(200, `{"success":false}`)(a.call("POST", base+"/unpublish", "ben", `{"sourceResumeId":"r1"}`))
	if ben := publish(t, a, "ben", "r1", "Plumber"); ben == id {
		t.Fatal("Ben replaced Ann's résumé")
	}

	// Admin routes.
	for _, call := range [][3]string{{"GET", base, ""}, {"PATCH", base + "/" + id, `{"title":"x"}`}, {"POST", base + "/" + id + "/unpublish", ""}} {
		a.expect(403, "Admin access required")(a.call(call[0], call[1], "ben", call[2]))
		a.expect(401, "Unauthorized")(a.call(call[0], call[1], "", call[2]))
	}
	a.expect(200, `"total":2`)(a.call("GET", base+"?limit=1", "boss", ""))
	a.expect(200, `"total":1`)(a.call("GET", base+"?keyword=chef", "boss", ""))
	a.expect(200, `{"items":[],"total":0}`)(a.call("GET", base+"?keyword=zzz", "boss", ""))
	a.expect(400, "limit")(a.call("GET", base+"?limit=101", "boss", ""))
	a.expect(200, `"title":"New","headline":"Chef"`)(a.call("PATCH", base+"/"+id, "boss", `{"title":"New"}`))
	a.expect(404, "")(a.call("PATCH", base+"/nope", "boss", `{"title":"New"}`))
	a.expect(400, "title")(a.call("PATCH", base+"/"+id, "boss", `{"title":"  "}`))
	a.expect(200, `{"success":true}`)(a.call("POST", base+"/"+id+"/unpublish", "boss", ""))
	a.expect(404, "")(a.call("GET", base+"/"+id, "", ""))
	a.expect(200, `{"success":true}`)(a.call("POST", base+"/unpublish", "ben", `{"sourceResumeId":"r1"}`))
}

func TestPublishRefusesBadDocuments(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "ann", "")
	good := resumeDocument("x")
	for name, document := range map[string]string{
		"missing":          `null`,
		"not an object":    `"text"`,
		"wrong version":    strings.Replace(good, `"version":1`, `"version":2`, 1),
		"unknown template": strings.Replace(good, `"classic"`, `"neon"`, 1),
		"missing section":  strings.Replace(good, `"summary"`, `"summery"`, 1),
	} {
		t.Run(name, func(t *testing.T) {
			a := api{t: t, handler: a.handler, db: a.db} // report on this subtest
			a.expect(400, "document")(a.call("POST", "/api/public-resumes", "ann", `{"sourceResumeId":"r","title":"t","document":`+document+`}`))
		})
	}
}

// API Gateway forwards public calls without checking a token, so identity
// headers on them were typed in by the caller.
func TestPublicRoutesIgnoreForgedIdentity(t *testing.T) {
	a := newAPI(t)
	for _, route := range (&Server{}).routes() {
		if route.public == nil {
			continue
		}
		s := &Server{limiter: newLimiter(1000, 1)}
		seen := false
		handler := s.open(nil, func(_ http.ResponseWriter, r *http.Request) {
			seen = true
			if len(r.Header.Values("X-Apigateway-Api-Userinfo"))+len(r.Header.Values("Authorization")) != 0 {
				t.Errorf("%s can see the caller's identity headers", route.pattern)
			}
		})
		request := httptest.NewRequest("GET", "/", nil)
		request.Header.Set("X-Apigateway-Api-Userinfo", base64.RawURLEncoding.EncodeToString([]byte(`{"sub":"firebase-boss"}`)))
		request.Header.Set("Authorization", "Bearer forged")
		handler(httptest.NewRecorder(), request)
		if !seen {
			t.Fatal("the handler did not run")
		}
	}
	forged := base64.RawURLEncoding.EncodeToString([]byte(`{"sub":"firebase-boss","email":"boss@example.test","email_verified":true}`))
	a.expect(404, "")(a.call("GET", "/api/public-resumes/x", "", "", "X-Apigateway-Api-Userinfo", forged))
}

func TestPublicRateLimit(t *testing.T) {
	a := newAPI(t)
	from := func(address string) int {
		// Whatever the caller types comes first and must not matter.
		status, _ := a.call("GET", "/api/public-resumes/x", "", "", "X-Forwarded-For", fmt.Sprintf("%d.0.0.1, %s, 10.0.0.1", time.Now().UnixNano()%250, address))
		return status
	}
	for range requestsPerMinute {
		if status := from("1.1.1.1"); status != 404 {
			t.Fatalf("got %d within the budget", status)
		}
	}
	if status := from("1.1.1.1"); status != 429 {
		t.Fatalf("got %d over the budget", status)
	}
	if status := from("2.2.2.2"); status != 404 {
		t.Fatalf("got %d: one address used up another's budget", status)
	}
}
