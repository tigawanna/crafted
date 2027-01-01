package stress

import (
	"context"
	"fmt"
	"math/rand/v2"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"
)

const flood = 10_000

// report is how a flood went. Status 0 means no answer at all.
type report struct {
	statuses map[int]int
	took     []time.Duration
	total    time.Duration
	errors   []string
}

// at returns the time within which this share of the requests was answered.
func (r report) at(share float64) time.Duration {
	return r.took[int(share*float64(len(r.took)-1))].Round(time.Millisecond)
}

// fire sends n requests at the same moment and waits for every answer.
func fire(n int, send func(i int) (int, string, error)) report {
	r := report{statuses: map[int]int{}, took: make([]time.Duration, n)}
	start := make(chan struct{}) // closing it releases all goroutines at once
	var mu sync.Mutex            // guards statuses and errors; took has a slot per goroutine
	var wait sync.WaitGroup
	for i := range n {
		wait.Go(func() {
			<-start
			began := time.Now()
			status, _, err := send(i)
			r.took[i] = time.Since(began)
			mu.Lock()
			defer mu.Unlock()
			r.statuses[status]++
			if err != nil && len(r.errors) < 3 {
				r.errors = append(r.errors, err.Error())
			}
		})
	}
	began := time.Now()
	close(start)
	wait.Wait()
	r.total = time.Since(began)
	slices.Sort(r.took)
	return r
}

func (s target) describe(t *testing.T, r report) {
	t.Helper()
	t.Logf("%v in %s: half within %s, 99%% within %s, slowest %s; server peak %d MB %v",
		r.statuses, r.total.Round(time.Millisecond), r.at(0.5), r.at(0.99), r.at(1), s.peakMemory(), r.errors)
}

// healthy checks that the server has recovered, database included.
func (s target) healthy(t *testing.T) {
	t.Helper()
	began := time.Now()
	if status, body, err := s.send("GET", "/ready", "", ""); status != 200 {
		t.Errorf("not ready afterwards: %d %s %v", status, body, err)
	}
	if took := time.Since(began); took > time.Second {
		t.Errorf("still slow afterwards: %s", took)
	}
}

// addUsers inserts n verified premium users named u1, u2 and so on.
func (s target) addUsers(t *testing.T, n int) {
	t.Helper()
	for _, statement := range []string{
		`INSERT INTO "user" (id, name, email, email_verified, role) SELECT 'u'||i, 'u'||i, 'u'||i||'@example.test', true, 'user' FROM generate_series(1, %d) i`,
		`INSERT INTO auth_identity (id, provider, subject, user_id) SELECT 'i'||i, 'firebase', 'firebase-u'||i, 'u'||i FROM generate_series(1, %d) i`,
		`INSERT INTO user_entitlement (id, user_id, code, tier, status, source) SELECT 'e'||i, 'u'||i, 'premium', 'pro', 'active', 'admin' FROM generate_series(1, %d) i`,
	} {
		if _, err := s.db.DB().Exec(fmt.Sprintf(statement, n)); err != nil {
			t.Fatal(err)
		}
	}
}

func edit(id string) string {
	return fmt.Sprintf(`[{"eventId":%q,"collectionId":"resume","type":"insert","key":"r","payload":{"id":"r"},"txId":%q,"clientId":"c","schemaVersion":1,"timestamp":1}]`, id, id)
}

func TestTenThousandUsersPushAtOnce(t *testing.T) {
	s := start(t)
	s.addUsers(t, flood)
	r := fire(flood, func(i int) (int, string, error) {
		return s.send("POST", "/api/sync/events", fmt.Sprint("u", i+1), edit(fmt.Sprint("e", i+1)))
	})
	s.describe(t, r)
	// Whatever was answered with 200 must be there, once, under its own user.
	if stored := s.number(t, `SELECT count(*) FROM sync_event WHERE 'u' || substr(event_id, 2) = user_id`); stored != r.statuses[200] || stored != flood {
		t.Errorf("%d of %d edits stored, %d confirmed", stored, flood, r.statuses[200])
	}
	s.healthy(t)
}

// The same load as Cloud Run hands it over: at most 40 requests at a time
// (maxInstanceRequestConcurrency), with 256 MB of memory to handle them in.
func TestTenThousandPushesThroughCloudRunsQueue(t *testing.T) {
	s := start(t)
	s.addUsers(t, flood)
	places := make(chan struct{}, 40) // sending blocks while all 40 are taken
	r := fire(flood, func(i int) (int, string, error) {
		places <- struct{}{}
		defer func() { <-places }()
		return s.send("POST", "/api/sync/events", fmt.Sprint("u", i+1), edit(fmt.Sprint("e", i+1)))
	})
	s.describe(t, r)
	if stored := s.number(t, `SELECT count(*) FROM sync_event`); stored != flood || r.statuses[200] != flood {
		t.Errorf("%d of %d edits stored", stored, flood)
	}
	if memory := s.peakMemory(); memory > 200 {
		t.Errorf("used %d MB; Cloud Run stops it at 256", memory)
	}
	s.healthy(t)
}

func TestTenThousandNewAccountsAtOnce(t *testing.T) {
	s := start(t)
	r := fire(flood, func(i int) (int, string, error) { return s.send("GET", "/api/sync/access", fmt.Sprint("new", i), "") })
	s.describe(t, r)
	if accounts := s.number(t, `SELECT count(*) FROM "user"`); accounts != flood || r.statuses[200] != flood {
		t.Errorf("%d accounts from %d first visits", accounts, flood)
	}
	s.healthy(t)
}

func TestOneUserFloods(t *testing.T) {
	s := start(t)
	s.addUsers(t, 2)
	var calm report
	var wait sync.WaitGroup
	wait.Go(func() { // someone else, working normally in the middle of it
		time.Sleep(50 * time.Millisecond)
		calm = fire(20, func(i int) (int, string, error) {
			return s.send("POST", "/api/sync/events", "u2", edit(fmt.Sprint("calm", i)))
		})
	})
	r := fire(flood, func(i int) (int, string, error) {
		return s.send("POST", "/api/sync/events", "u1", edit(fmt.Sprint("e", i)))
	})
	wait.Wait()
	s.describe(t, r)
	s.describe(t, calm)
	if r.statuses[200] != 100 || r.statuses[429] != flood-100 {
		t.Errorf("the limit is 100 a minute, but: %v", r.statuses)
	}
	if calm.statuses[200] != 20 {
		t.Errorf("another user was caught up in it: %v", calm.statuses)
	}
	s.healthy(t)
}

// Strangers with no account, broken bodies, wrong paths and real users, mixed.
func TestMixedTraffic(t *testing.T) {
	s := start(t)
	s.addUsers(t, flood)
	r := fire(flood, func(i int) (int, string, error) {
		user := fmt.Sprint("u", i+1)
		switch i % 8 {
		case 0:
			return s.send("GET", "/api/sync/events", "", "")
		case 1:
			return s.send("POST", "/api/sync/events", user, strings.Repeat("[", 50_000))
		case 2:
			return s.send("GET", "/api/admin/users", user, "")
		case 3:
			return s.send("GET", "/api/public-resumes/"+user, "", "")
		case 4:
			return s.send("GET", "/api/credits", user, "")
		case 5:
			return s.send("GET", "/health", "", "")
		case 6:
			return s.send("GET", "/api/sync/events", user, "")
		default:
			return s.send("POST", "/api/sync/events", user, edit(fmt.Sprint("m", i)))
		}
	})
	s.describe(t, r)
	for status := range r.statuses {
		if status == 0 || status >= 500 {
			t.Errorf("%d requests ended in %d", r.statuses[status], status)
		}
	}
	if stored := s.number(t, `SELECT count(*) FROM sync_event`); stored != flood/8 {
		t.Errorf("%d of %d edits stored", stored, flood/8)
	}
	s.healthy(t)
}

// Clients that give up while waiting must not hold on to database connections,
// and a push is stored whole or not at all.
func TestTenThousandClientsHangUp(t *testing.T) {
	s := start(t)
	s.addUsers(t, flood)
	r := fire(flood, func(i int) (int, string, error) {
		ctx, cancel := context.WithTimeout(context.Background(), time.Duration(rand.IntN(3000))*time.Millisecond)
		defer cancel()
		pair := strings.TrimSuffix(edit(fmt.Sprintf("a%d", i)), "]") + "," + strings.TrimPrefix(edit(fmt.Sprintf("b%d", i)), "[")
		return s.sendWithin(ctx, "POST", "/api/sync/events", fmt.Sprint("u", i+1), pair)
	})
	s.describe(t, r)
	time.Sleep(time.Second) // let the last abandoned requests wind down
	if halves := s.number(t, `SELECT count(*) FROM (SELECT user_id FROM sync_event GROUP BY user_id HAVING count(*) <> 2) h`); halves != 0 {
		t.Errorf("%d pushes were stored by half", halves)
	}
	if stored := s.number(t, `SELECT count(DISTINCT user_id) FROM sync_event`); stored < r.statuses[200] {
		t.Errorf("%d confirmed but only %d stored", r.statuses[200], stored)
	}
	s.healthy(t)
}
