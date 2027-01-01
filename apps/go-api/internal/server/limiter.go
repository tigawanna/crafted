package server

import (
	"math"
	"sync"
	"time"
)

// limiter counts requests per user in a fixed window.
//
// Nest keeps these counters in Postgres so every instance shares them, which
// costs a database write per request. Here they live in memory: at most two
// instances run, so the worst case is twice the budget, for no database work.
type limiter struct {
	max    int
	window time.Duration

	// mu guards windows and swept. Every request reads and changes it from its own
	// goroutine, and a Go map breaks if two goroutines write it at once. The
	// lock is held only for this bit of arithmetic, never across a query or
	// another call, so nothing can be waiting on us while we wait on it.
	mu      sync.Mutex
	windows map[string]window
	swept   time.Time // when dropExpired last ran
}

type window struct {
	count int
	ends  time.Time
}

func newLimiter(max int, every time.Duration) *limiter {
	return &limiter{max: max, window: every, windows: map[string]window{}}
}

// allow counts one request. When the user is over budget it returns false and
// how many seconds to wait.
func (l *limiter) allow(user string) (retryAfter int, ok bool) {
	now := time.Now()
	l.mu.Lock()
	defer l.mu.Unlock()

	current, found := l.windows[user]
	if !found || !now.Before(current.ends) {
		l.dropExpired(now)
		current = window{ends: now.Add(l.window)}
	}
	current.count++
	l.windows[user] = current // the map holds copies, so store the change back
	if current.count > l.max {
		return int(math.Ceil(current.ends.Sub(now).Seconds())), false
	}
	return 0, true
}

// dropExpired forgets users who went quiet, so the map cannot grow forever.
// It looks at everyone, so it runs once per window at most: on every new user,
// a crowd arriving together would make each of them wait for a longer look.
// The caller must hold mu.
func (l *limiter) dropExpired(now time.Time) {
	if now.Sub(l.swept) < l.window {
		return
	}
	l.swept = now
	for user, current := range l.windows {
		if !now.Before(current.ends) {
			delete(l.windows, user)
		}
	}
}
