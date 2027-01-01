package server

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/auth"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
	"github.com/tigawanna/crafted/apps/go-api/internal/testdb"
)

const webApp = "https://app.example.test"

// fakeAuth trusts a header, so these tests can be any user. Real tokens are
// covered in package auth.
type fakeAuth struct{}

func (fakeAuth) Authenticate(_ context.Context, header http.Header) (auth.Identity, error) {
	user := header.Get("X-Test-User")
	if user == "" {
		return auth.Identity{}, auth.ErrUnauthenticated
	}
	return auth.Identity{
		UID: "firebase-" + user, Email: user + "@example.test", EmailVerified: header.Get("X-Test-Unverified") == "",
	}, nil
}

// fakeFirebase remembers what the server would have sent to Firebase.
type fakeFirebase struct {
	mu     sync.Mutex // guards claims: requests set them from their own goroutines
	claims map[string]string
	down   bool
}

func (f *fakeFirebase) CustomToken(_ context.Context, uid string) (string, error) {
	if f.down {
		return "", errors.New("firebase is down")
	}
	return "token-for-" + uid, nil
}

func (f *fakeFirebase) SetClaims(_ context.Context, uid string, claims map[string]any) error {
	if f.down {
		return errors.New("firebase is down")
	}
	encoded, err := json.Marshal(claims)
	f.mu.Lock()
	defer f.mu.Unlock()
	f.claims[uid] = string(encoded)
	return err
}

type api struct {
	t        testing.TB
	handler  http.Handler
	db       *dbx.DB
	firebase *fakeFirebase
}

func newAPI(t testing.TB) api {
	t.Helper()
	db := testdb.Open(t)
	a := api{t: t, db: db, firebase: &fakeFirebase{claims: map[string]string{}}}
	return a.restarted()
}

// restarted is the same database behind a new server, whose request budgets
// have not been touched. Tests that send a lot use it to stay under them.
func (a api) restarted() api {
	a.t.Helper()
	handler, err := New(Options{DB: a.db, Auth: fakeAuth{}, Firebase: a.firebase, Origins: []string{webApp}, Production: true})
	if err != nil {
		a.t.Fatal(err)
	}
	a.handler = handler // a is a copy, so the caller's api is unchanged
	return a
}

// call sends a request and returns the status and the body without its newline.
// headers are name, value pairs.
func (a api) call(method, path, user, body string, headers ...string) (int, string) {
	a.t.Helper()
	request := httptest.NewRequest(method, path, strings.NewReader(body))
	request.Header.Set("X-Test-User", user)
	for i := 0; i < len(headers); i += 2 {
		request.Header.Set(headers[i], headers[i+1])
	}
	response := httptest.NewRecorder() // records the answer in memory; no network
	a.handler.ServeHTTP(response, request)
	return response.Code, strings.TrimSpace(response.Body.String())
}

func (a api) expect(wantStatus int, wantBody string) func(status int, body string) {
	return func(status int, body string) {
		a.t.Helper()
		if status != wantStatus || !strings.Contains(body, wantBody) {
			a.t.Fatalf("got %d %s\nwant %d %s", status, body, wantStatus, wantBody)
		}
	}
}

func resumeEvent(id, key string) string {
	return fmt.Sprintf(`{"eventId":%q,"collectionId":"resume","type":"insert","key":%q,"payload":{"id":%q},"previous":null,"txId":%q,"clientId":"c","schemaVersion":1,"timestamp":1,"baseVersion":null}`, id, key, key, id)
}

func TestAccessAndPush(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "pro", "pro")
	testdb.AddUser(t, a.db, "max", "max")
	testdb.AddUser(t, a.db, "free", "")
	const access, log = "/api/sync/access", "/api/sync/events"

	a.expect(200, `{"allowed":true,"reason":null,"resumes":{"used":0,"limit":20}}`)(a.call("GET", access, "pro", ""))
	a.expect(200, `"resumes":{"used":0,"limit":40}`)(a.call("GET", access, "max", ""))
	a.expect(200, `{"allowed":false,"reason":"PREMIUM_REQUIRED","resumes":null}`)(a.call("GET", access, "free", ""))
	a.expect(403, `"code":"PREMIUM_REQUIRED"`)(a.call("POST", log, "free", "["+resumeEvent("f", "f")+"]"))
	a.expect(200, `"events":[]`)(a.call("GET", log, "free", "")) // reading back stays open
	a.expect(401, `Unauthorized`)(a.call("GET", access, "", ""))

	var batch []string
	for i := range 21 {
		batch = append(batch, resumeEvent(fmt.Sprint("e", i), fmt.Sprint("r", i)))
	}
	status, body := a.call("POST", log, "pro", "["+strings.Join(batch, ",")+"]")
	a.expect(200, `"failed":[{"eventId":"e20","message":"Résumé limit reached (20). Upgrade for more résumés.","code":"RESUME_LIMIT","retryable":false}]`)(status, body)
	a.expect(200, `"resumes":{"used":20,"limit":20}`)(a.call("GET", access, "pro", ""))
	a.expect(200, `"key":"r0","payload":{"id":"r0"},"previous":null`)(a.call("GET", log+"?since=0", "pro", ""))

	// The expiry is checked in SQL, so an ended plan stops pushes at once.
	_, err := a.db.Update(models.UserEntitlement{}.TableName(),
		dbx.Params{models.UserEntitlementCols.ExpiresAt: time.Now().Add(-time.Minute)},
		dbx.HashExp{models.UserEntitlementCols.UserID: "max"}).Execute()
	if err != nil {
		t.Fatal(err)
	}
	a.expect(200, `PREMIUM_REQUIRED`)(a.call("GET", access, "max", ""))
	a.expect(200, `EMAIL_UNVERIFIED`)(a.call("GET", access, "pro", "", "X-Test-Unverified", "1"))
	a.expect(403, `EMAIL_UNVERIFIED`)(a.call("POST", log, "pro", "[]", "X-Test-Unverified", "1"))
}

func TestBadPushes(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "pro", "pro")
	const log = "/api/sync/events"
	good := resumeEvent("e", "r")
	for name, body := range map[string]string{
		"not json":          `{`,
		"not a list":        `{"eventId":"e"}`,
		"null event":        `[null]`,
		"unknown type":      "[" + strings.Replace(good, `"insert"`, `"upsert"`, 1) + "]",
		"payload is a list": "[" + strings.Replace(good, `{"id":"r"}`, `[]`, 1) + "]",
		"key is an object":  "[" + strings.Replace(good, `"key":"r"`, `"key":{}`, 1) + "]",
		"no key":            "[" + strings.Replace(good, `"key":"r",`, ``, 1) + "]",
		"key is null":       "[" + strings.Replace(good, `"key":"r"`, `"key":null`, 1) + "]",
		"no schema version": "[" + strings.Replace(good, `"schemaVersion":1,`, ``, 1) + "]",
		"no timestamp":      "[" + strings.Replace(good, `"timestamp":1,`, ``, 1) + "]",
		"no transaction id": "[" + strings.Replace(good, `"txId":"e"`, `"txId":""`, 1) + "]",
	} {
		t.Run(name, func(t *testing.T) { a.expect(400, `"statusCode":400`)(a.call("POST", log, "pro", body)) })
	}
	a.expect(413, "too large")(a.call("POST", log, "pro", "["+strings.Repeat(" ", maxBody)+"]"))
	a.expect(200, `"confirmed":[{"eventId":"e"`)(a.call("POST", log, "pro", "["+strings.Replace(good, `"key":"r"`, `"key":7`, 1)+"]"))
	a.expect(400, "since")(a.call("GET", log+"?since=-1", "pro", ""))
	a.expect(405, "")(a.call("DELETE", log, "pro", ""))
}

func TestAccounts(t *testing.T) {
	a := newAPI(t)
	// First request ever: the account is created and found again afterwards.
	a.expect(200, "PREMIUM_REQUIRED")(a.call("GET", "/api/sync/access", "newcomer", ""))
	a.expect(200, "PREMIUM_REQUIRED")(a.call("GET", "/api/sync/access", "newcomer", ""))
	var users int
	if err := a.db.Select("COUNT(*)").From(models.User{}.TableName()).Row(&users); err != nil || users != 1 {
		t.Fatalf("%d users, %v", users, err)
	}

	// Same email, different sign-in: never linked silently.
	_, err := a.db.Update(models.AuthIdentity{}.TableName(), dbx.Params{models.AuthIdentityCols.Subject: "someone-else"}, nil).Execute()
	if err != nil {
		t.Fatal(err)
	}
	a.expect(403, "IDENTITY_LINK_REQUIRED")(a.call("GET", "/api/sync/access", "newcomer", ""))

	testdb.AddUser(t, a.db, "banned", "pro")
	_, err = a.db.Update(models.User{}.TableName(), dbx.Params{models.UserCols.Banned: true}, dbx.HashExp{models.UserCols.ID: "banned"}).Execute()
	if err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{"/api/sync/access", "/api/sync/events", "/api/admin/stats"} {
		a.expect(403, "Account is banned")(a.call("GET", path, "banned", ""))
	}
}

func TestAdminStats(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "member", "pro")
	testdb.AddUser(t, a.db, "boss", "pro")
	_, err := a.db.Update(models.User{}.TableName(), dbx.Params{models.UserCols.Role: "user, admin"}, dbx.HashExp{models.UserCols.ID: "boss"}).Execute()
	if err != nil {
		t.Fatal(err)
	}
	a.expect(200, "confirmed")(a.call("POST", "/api/sync/events", "member", "["+resumeEvent("e", "r")+"]"))
	a.expect(403, "Admin access required")(a.call("GET", "/api/admin/stats", "member", ""))
	status, body := a.call("GET", "/api/admin/stats", "boss", "")
	a.expect(200, `"users":2,"admins":1`)(status, body)
	a.expect(200, `"events":1,"unprojectedEvents":1,"eventsLast24h":1`)(status, body)
}

func TestBrowserRules(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "pro", "pro")
	preflight := func(origin string) http.Header {
		request := httptest.NewRequest("OPTIONS", "/api/sync/events", nil)
		request.Header.Set("Origin", origin)
		response := httptest.NewRecorder()
		a.handler.ServeHTTP(response, request)
		if response.Code != http.StatusNoContent {
			t.Fatalf("preflight: %d", response.Code)
		}
		return response.Header()
	}
	if got := preflight(webApp).Get("Access-Control-Allow-Origin"); got != webApp {
		t.Fatalf("our web app was refused: %q", got)
	}
	if got := preflight("https://evil.test").Get("Access-Control-Allow-Origin"); got != "" {
		t.Fatalf("another site was allowed: %q", got)
	}
	a.expect(200, "confirmed")(a.call("POST", "/api/sync/events", "pro", "[]", "Origin", webApp, "Sec-Fetch-Site", "cross-site"))
	a.expect(403, "Cross-site")(a.call("POST", "/api/sync/events", "pro", "[]", "Origin", "https://evil.test", "Sec-Fetch-Site", "cross-site"))
	a.expect(200, "confirmed")(a.call("POST", "/api/sync/events", "pro", "[]")) // the desktop app sends neither header
}

func TestHealth(t *testing.T) {
	a := newAPI(t)
	a.expect(200, "ok")(a.call("GET", "/health", "", ""))
	a.expect(200, "ok")(a.call("GET", "/ready", "", ""))
	a.db.Close()
	a.expect(200, "ok")(a.call("GET", "/health", "", ""))
	a.expect(503, "database unavailable")(a.call("GET", "/ready", "", ""))
}

func TestLimiter(t *testing.T) {
	limit := newLimiter(2, time.Hour)
	for i, want := range []bool{true, true, false} {
		if _, ok := limit.allow("ann"); ok != want {
			t.Fatalf("request %d: got %v", i+1, ok)
		}
	}
	if _, ok := limit.allow("ben"); !ok {
		t.Fatal("ann's requests counted against ben")
	}
	short := newLimiter(1, time.Nanosecond)
	short.allow("ann")
	time.Sleep(time.Millisecond)
	if _, ok := short.allow("ben"); !ok || len(short.windows) != 1 {
		t.Fatalf("expired windows were kept: %v", short.windows)
	}
}

// Each route counts on its own, as in Nest.
func TestEachRouteHasItsOwnBudget(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "pro", "pro")
	testdb.AddUser(t, a.db, "ben", "pro")
	const access = "/api/sync/access"
	for range requestsPerMinute {
		a.expect(200, "allowed")(a.call("GET", access, "pro", ""))
	}
	a.expect(429, "Too many requests")(a.call("GET", access, "pro", ""))
	a.expect(200, "events")(a.call("GET", "/api/sync/events", "pro", ""))       // another route
	a.expect(200, "confirmed")(a.call("POST", "/api/sync/events", "pro", "[]")) // same path, another method
	a.expect(200, "allowed")(a.call("GET", access, "ben", ""))                  // another user

	for range 5 { // perMinute in routes.go
		a.expect(200, "claimed")(a.call("POST", "/api/waitlist/claim", "pro", ""))
	}
	a.expect(429, "Too many requests")(a.call("POST", "/api/waitlist/claim", "pro", ""))
}

// The web app reads these through a client generated from Nest's DTO.
func TestStatsShape(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "boss", "")
	if _, err := a.db.Update(models.User{}.TableName(), dbx.Params{models.UserCols.Role: "admin"}, nil).Execute(); err != nil {
		t.Fatal(err)
	}
	_, body := a.call("GET", "/api/admin/stats", "boss", "")
	var fields map[string]any
	if err := json.Unmarshal([]byte(body), &fields); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"users", "admins", "resumes", "publicResumes", "jobs", "events", "unprojectedEvents", "eventsLast24h", "activeSessions", "lastProjectedSeq"} {
		if _, ok := fields[name]; !ok {
			t.Errorf("missing %s", name)
		}
	}
	if len(fields) != 10 {
		t.Errorf("unexpected fields: %s", body)
	}
}
