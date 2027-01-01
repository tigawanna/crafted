package server

import (
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"testing"

	"github.com/tigawanna/crafted/apps/go-api/internal/testdb"
)

// together runs call n times at the same moment and returns the statuses and
// bodies. Each runs on its own server over the same database, the way several
// Cloud Run instances would, so only the database can keep them apart.
func together(a api, n int, call func(a api, i int) (int, string)) (statuses map[int]int, bodies []string) {
	statuses, bodies = map[int]int{}, make([]string, n)
	start := make(chan struct{}) // nothing is sent on it: closing it releases every goroutine at once
	var mu sync.Mutex            // guards statuses; each goroutine has its own slot in bodies
	var wait sync.WaitGroup
	for i := range n {
		server := a.restarted()
		wait.Go(func() { // Go counts one up now, and down when the function returns
			<-start
			status, body := call(server, i)
			bodies[i] = body
			mu.Lock()
			defer mu.Unlock()
			statuses[status]++
		})
	}
	close(start)
	wait.Wait()
	return statuses, bodies
}

func TestFirstSignInManyTimesAtOnce(t *testing.T) {
	a := newAPI(t)
	statuses, _ := together(a, 50, func(a api, _ int) (int, string) { return a.call("GET", "/api/sync/access", "newcomer", "") })
	if statuses[200] != 50 {
		t.Errorf("statuses: %v", statuses)
	}
	if users := columnText(t, a, `SELECT count(*)::text FROM "user"`); users != "1" {
		t.Errorf("%s accounts", users)
	}
}

func TestWaitlistAtOnce(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "ann", "")
	statuses, _ := together(a, 40, func(a api, i int) (int, string) {
		email := "ann@example.test"
		if i%2 == 0 {
			email = " ANN@Example.test "
		}
		return a.call("POST", "/api/waitlist", "", fmt.Sprintf(`{"email":%q,"consent":true}`, email))
	})
	if entries := columnText(t, a, `SELECT count(*)::text FROM waitlist_entry`); statuses[200] != 40 || entries != "1" {
		t.Errorf("%v, %s entries", statuses, entries)
	}
	statuses, _ = together(a, 40, func(a api, _ int) (int, string) { return a.call("POST", "/api/waitlist/claim", "ann", "") })
	plans := columnText(t, a, `SELECT count(*)::text FROM user_entitlement`)
	credits := columnText(t, a, `SELECT string_agg(monthly_balance::text, ',') FROM credit_wallet`)
	if statuses[200] != 40 || plans != "1" || credits != "20" {
		t.Errorf("%v, %s plans, %s credits", statuses, plans, credits)
	}
}

func TestDesktopCodeWorksOnceAtOnce(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "ann", "")
	verifier := strings.Repeat("v", 43)
	_, body := a.call("POST", "/api/auth/desktop/code", "ann",
		fmt.Sprintf(`{"codeChallenge":%q,"redirectUri":"cravfted://auth/callback"}`, challengeFor(verifier)))
	var code struct{ Code string }
	if err := json.Unmarshal([]byte(body), &code); err != nil || code.Code == "" {
		t.Fatalf("%v %s", err, body)
	}
	statuses, _ := together(a, 40, func(a api, _ int) (int, string) {
		return redeem(a, code.Code, verifier, "cravfted://auth/callback")
	})
	if statuses[200] != 1 || statuses[400] != 39 {
		t.Errorf("statuses: %v", statuses)
	}
}

func TestCreditsAtOnce(t *testing.T) {
	a := newAPI(t)
	makeAdmin(t, a, "boss")
	testdb.AddUser(t, a.db, "ann", "pro")
	statuses, _ := together(a, 60, func(a api, i int) (int, string) {
		switch i % 3 {
		case 0:
			return a.call("GET", "/api/credits", "ann", "") // hands out the month's 20, once
		case 1:
			return a.call("POST", "/api/admin/credits/ann/grants", "boss", `{"amount":3,"reason":"r"}`)
		default:
			return a.call("PATCH", "/api/admin/credits/ann", "boss", `{"bucket":"bonus","amount":-1,"reason":"r"}`)
		}
	})
	// Some corrections may be refused for going below zero; the books must match anyway.
	wallet := columnText(t, a, `SELECT monthly_balance || '/' || bonus_balance FROM credit_wallet`)
	ledger := columnText(t, a, `SELECT sum(amount) FILTER (WHERE bucket = 'monthly') || '/' || sum(amount) FILTER (WHERE bucket = 'bonus') FROM credit_ledger`)
	if wallet != ledger || !strings.HasPrefix(wallet, "20/") || statuses[500] != 0 {
		t.Errorf("%v: wallet %s, ledger %s", statuses, wallet, ledger)
	}
}

func TestPublishAtOnceKeepsOneLink(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "ann", "")
	statuses, _ := together(a, 30, func(a api, _ int) (int, string) {
		return a.call("POST", "/api/public-resumes", "ann", fmt.Sprintf(`{"sourceResumeId":"r","title":"t","document":%s}`, resumeDocument("x")))
	})
	if rows := columnText(t, a, `SELECT count(*)::text FROM public_resume`); statuses[201] != 30 || rows != "1" {
		t.Errorf("%v, %s links", statuses, rows)
	}
}

func TestSameBatchAtOnceIsStoredOnce(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "ann", "pro")
	testdb.AddUser(t, a.db, "eve", "pro")
	statuses, bodies := together(a, 40, func(a api, i int) (int, string) {
		user := []string{"ann", "eve"}[i%2] // eve sends ann's event ids as her own
		return a.call("POST", "/api/sync/events", user, "["+skillEvent("e1", "k", "{}")+","+skillEvent("e2", "k", "{}")+"]")
	})
	owners := columnText(t, a, `SELECT count(*) || ' of ' || count(DISTINCT user_id) FROM sync_event`)
	if statuses[200] != 40 || (owners != "2 of 1" && owners != "2 of 2") {
		t.Errorf("%v, %s", statuses, owners)
	}
	// Each device hears the truth: confirmed only when the event is its own.
	for i, body := range bodies {
		_, mine := a.restarted().call("GET", "/api/sync/events", []string{"ann", "eve"}[i%2], "")
		for _, id := range []string{"e1", "e2"} {
			confirmed := strings.Contains(strings.Split(body, `"failed"`)[0], id)
			if confirmed != strings.Contains(mine, `"eventId":"`+id) {
				t.Fatalf("told %s\nbut has %s", body, mine)
			}
		}
	}
}

// A device that follows its cursor while others push must see every edit once.
func TestPullWhileOthersPush(t *testing.T) {
	a := newAPI(t)
	testdb.AddUser(t, a.db, "ann", "pro")
	const devices, edits = 12, 25
	done := make(chan struct{})
	go func() {
		defer close(done) // tells the loop below that everything has been pushed
		together(a, devices, func(a api, device int) (int, string) {
			for i := range edits {
				a.call("POST", "/api/sync/events", "ann", "["+skillEvent(fmt.Sprintf("d%d-%d", device, i), "k", "{}")+"]")
			}
			return 200, ""
		})
	}()
	seen, cursor := map[string]int{}, "0"
	for finished := false; ; {
		select { // default makes this a check that does not wait
		case <-done:
			finished = true
		default:
		}
		_, body := a.restarted().call("GET", "/api/sync/events?since="+cursor, "ann", "")
		page := readPage(t, body)
		for _, event := range page.Events {
			seen[event.EventID]++
		}
		cursor = page.Cursor
		if finished && len(page.Events) == 0 {
			break
		}
	}
	for id, times := range seen {
		if times != 1 {
			t.Errorf("%s arrived %d times", id, times)
		}
	}
	if len(seen) != devices*edits {
		t.Errorf("saw %d of %d edits", len(seen), devices*edits)
	}
}
