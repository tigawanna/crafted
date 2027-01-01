package server

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"strings"
	"testing"

	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/testdb"
)

const callback = "http://127.0.0.1:4321/auth/callback"

var verifier = strings.Repeat("v", 43)

func challengeFor(verifier string) string {
	sum := sha256.Sum256([]byte(verifier))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

func mint(t *testing.T, a api, user string) string {
	t.Helper()
	status, body := a.call("POST", "/api/auth/desktop/code", user,
		fmt.Sprintf(`{"codeChallenge":%q,"redirectUri":%q}`, challengeFor(verifier), callback))
	a.expect(200, "expiresAt")(status, body)
	var answer struct{ Code string }
	if err := json.Unmarshal([]byte(body), &answer); err != nil {
		t.Fatal(err)
	}
	return answer.Code
}

func redeem(a api, code, verifier, redirect string) (int, string) {
	return a.call("POST", "/api/auth/desktop/token", "", fmt.Sprintf(`{"code":%q,"codeVerifier":%q,"redirectUri":%q}`, code, verifier, redirect))
}

func TestDesktopSignIn(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "ann", "")

	code := mint(t, a, "ann")
	a.expect(200, `{"customToken":"token-for-firebase-ann"}`)(redeem(a, code, verifier, callback))
	a.expect(400, "INVALID_GRANT")(redeem(a, code, verifier, callback)) // used up

	// A wrong attempt also uses the code up.
	code = mint(t, a, "ann")
	a.expect(400, "INVALID_GRANT")(redeem(a, code, strings.Repeat("w", 43), callback))
	a.expect(400, "INVALID_GRANT")(redeem(a, code, verifier, callback))
	a.expect(400, "INVALID_GRANT")(redeem(a, mint(t, a, "ann"), verifier, "http://127.0.0.1:1/auth/callback"))

	code = mint(t, a, "ann")
	if strings.Contains(columnText(t, a, "SELECT code_hash FROM desktop_auth_code"), code) {
		t.Error("the code is stored as is")
	}
	run(t, a, `UPDATE desktop_auth_code SET expires_at = now() - interval '1 second'`)
	a.expect(400, "INVALID_GRANT")(redeem(a, code, verifier, callback))

	code = mint(t, a, "ann")
	a.firebase.down = true
	a.expect(503, "CUSTOM_TOKEN_UNAVAILABLE")(redeem(a, code, verifier, callback))
	a.firebase.down = false

	code = mint(t, a, "ann")
	run(t, a, `UPDATE "user" SET banned = true`)
	a.expect(403, "Account is banned")(redeem(a, code, verifier, callback))
	a.expect(401, "")(a.call("POST", "/api/auth/desktop/code", "", "{}"))
}

func TestDesktopRedirects(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "ann", "")
	testdb.AddUser(t, a.db, "ben", "")
	ask := func(user, redirect string) (int, string) {
		return a.call("POST", "/api/auth/desktop/code", user, fmt.Sprintf(`{"codeChallenge":%q,"redirectUri":%q}`, challengeFor(verifier), redirect))
	}
	for _, good := range []string{"cravfted://auth/callback", callback, "http://[::1]:9/auth/callback"} {
		a.expect(200, "code")(ask("ann", good))
	}
	for _, bad := range []string{
		"cravfted-dev://auth/callback", "cravfted://auth/callback?x=1", "https://127.0.0.1:1/auth/callback",
		"http://127.0.0.1/auth/callback", "http://127.0.0.1:80/auth/callback", "http://127.0.0.1:99999/auth/callback",
		"http://localhost:1/auth/callback", "http://127.0.0.1:1@evil.test/auth/callback", "http://evil.test:1/auth/callback",
	} {
		a.expect(400, "REDIRECT_NOT_ALLOWED")(ask("ben", bad))
	}
}

func TestWaitlist(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "ann", "")
	testdb.AddUser(t, a.db, "ben", "")
	count := func() string { return columnText(t, a, "SELECT count(*)::text FROM waitlist_entry") }
	join := func(address, body string) (int, string) {
		return a.call("POST", "/api/waitlist", "", body, "X-Forwarded-For", address+", 10.0.0.1")
	}

	// The same answer whether or not the address was there, and for bots.
	a.expect(200, `{"joined":true}`)(join("1.1.1.1", `{"email":" Ann@Example.test ","consent":true}`))
	a.expect(200, `{"joined":true}`)(join("1.1.1.1", `{"email":"ann@example.test","consent":true,"source":"dashboard"}`))
	a.expect(200, `{"joined":true}`)(join("1.1.1.1", `{"email":"bot@example.test","consent":true,"website":"x"}`))
	if got := count(); got != "1" {
		t.Fatalf("%s entries, want 1", got)
	}
	a.expect(400, "consent")(join("2.2.2.2", `{"email":"x@example.test"}`))
	for _, bad := range []string{"nope", ".a@example.test", "a..b@example.test", "a@example", "a@example.test\nx"} {
		encoded, _ := json.Marshal(bad)
		a.expect(400, "email")(join("3.3.3.3", `{"consent":true,"email":`+string(encoded)+`}`))
	}
	a.expect(429, "")(join("3.3.3.3", `{}`))

	// Ann's place is hers alone, and only with a verified address.
	a.expect(200, `{"claimed":false}`)(a.call("POST", "/api/waitlist/claim", "ben", ""))
	a.expect(200, `{"claimed":false}`)(a.call("POST", "/api/waitlist/claim", "ann", "", "X-Test-Unverified", "yes"))
	a.expect(200, `"allowed":false`)(a.call("GET", "/api/sync/access", "ann", ""))
	a.expect(200, `{"claimed":true}`)(a.call("POST", "/api/waitlist/claim", "ann", ""))
	a.expect(200, `{"claimed":true}`)(a.call("POST", "/api/waitlist/claim", "ann", ""))
	a.expect(200, `"allowed":true`)(a.call("GET", "/api/sync/access", "ann", ""))
	if got := columnText(t, a, "SELECT count(*)::text FROM user_entitlement"); got != "1" {
		t.Errorf("%s plans, want 1", got)
	}
	want := `{"appRole":null,"claimVersion":1,"creditsAvailable":true,"entitlements":["premium"],"premium":{"source":"waitlist","tier":"pro"},"waitlist":true}`
	if got := a.firebase.claims["firebase-ann"]; got != want {
		t.Errorf("claims:\n got %s\nwant %s", got, want)
	}
}

func TestClaimsAreRetried(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "ann", "")
	run(t, a, `INSERT INTO waitlist_entry (id, email, source, consent_at) VALUES ('w', 'ann@example.test', 'landing', now())`)
	a.firebase.down = true
	a.expect(200, `{"claimed":true}`)(a.call("POST", "/api/waitlist/claim", "ann", ""))
	const state = "SELECT status || ' ' || attempts FROM auth_claim_outbox"
	if got := columnText(t, a, state); got != "failed 1" {
		t.Fatalf("got %s", got)
	}
	a.firebase.down = false
	a.expect(200, "")(a.call("GET", "/api/sync/access", "ann", "")) // too soon
	if got := columnText(t, a, state); got != "failed 1" {
		t.Fatalf("got %s", got)
	}
	run(t, a, `UPDATE auth_claim_outbox SET available_at = now()`)
	a.expect(200, "")(a.call("GET", "/api/sync/access", "ann", ""))
	if got := columnText(t, a, state); got != "delivered 2" || a.firebase.claims["firebase-ann"] == "" {
		t.Fatalf("got %s", got)
	}
}

func TestWallet(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "ann", "pro")
	testdb.AddUser(t, a.db, "ben", "pro")
	testdb.AddUser(t, a.db, "free", "")
	for _, call := range [][3]string{{"GET", "/api/credits", ""}, {"POST", "/api/credits/checks", `{"action":"create"}`}, {"GET", "/api/credits/ledger", ""}} {
		a.expect(403, "PREMIUM_REQUIRED")(a.call(call[0], call[1], "free", call[2]))
		a.expect(403, "EMAIL_UNVERIFIED")(a.call(call[0], call[1], "ann", call[2], "X-Test-Unverified", "yes"))
	}
	a.expect(200, `"monthly":20,"bonus":0,"available":20`)(a.call("GET", "/api/credits", "ann", ""))
	a.expect(200, `"available":20`)(a.call("POST", "/api/credits/checks", "ann", `{"action":"tailor"}`))
	a.expect(400, "action")(a.call("POST", "/api/credits/checks", "ann", `{"action":"steal"}`))
	a.expect(200, `"total":1,"totalPages":1},"periodKey"`)(a.call("GET", "/api/credits/ledger", "ann", ""))
	a.expect(200, `{"items":[],"pagination":{"page":1,"perPage":20,"total":0`)(a.call("GET", "/api/credits/ledger", "ben", ""))

	// Used up within the month: no second grant. Next month: the rest expires.
	run(t, a, `UPDATE credit_wallet SET monthly_balance = 0`)
	a.expect(200, `"monthly":0`)(a.call("GET", "/api/credits", "ann", ""))
	run(t, a, `DELETE FROM credit_ledger; UPDATE credit_wallet SET monthly_balance = 7, bonus_balance = 3, monthly_period_key = '2020-01'`)
	a.expect(200, `"monthly":20,"bonus":3,"available":23`)(a.call("GET", "/api/credits", "ann", ""))
	a.expect(200, `"amount":-7`)(a.call("GET", "/api/credits/ledger", "ann", ""))
}

// run and columnText reach around the API to set things up and look inside.
func run(t *testing.T, a api, statement string) {
	t.Helper()
	if _, err := a.db.DB().Exec(statement); err != nil {
		t.Fatal(err)
	}
}

func columnText(t *testing.T, a api, query string) string {
	t.Helper()
	var text string
	if err := a.db.NewQuery(query).Bind(dbx.Params{}).Row(&text); err != nil {
		t.Fatal(err)
	}
	return text
}
