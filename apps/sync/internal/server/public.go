package server

import (
	"net"
	"net/http"
	"strings"

	"github.com/tigawanna/crafted/apps/sync/internal/auth"
)

// anonymousFlood is how many times the per-address budget all addresses may use
// together on one public route. It holds even if someone finds a way to look
// like many addresses.
const anonymousFlood = 20

// open wraps a route anyone may call.
//
// API Gateway checks no token here, so whatever identity headers arrive were
// written by the caller. They are deleted before the handler runs: it cannot
// trust what it cannot see.
func (s *Server) open(own *limiter, next http.HandlerFunc) http.HandlerFunc {
	perAddress := own
	if perAddress == nil {
		perAddress = newLimiter(requestsPerMinute, s.limiter.window)
	}
	everyone := newLimiter(perAddress.max*anonymousFlood, perAddress.window)
	return func(w http.ResponseWriter, r *http.Request) {
		auth.RemoveIdentity(r.Header)
		if wait, ok := perAddress.allow(clientAddress(r)); !ok {
			tooManyRequests(w, wait)
			return
		}
		if wait, ok := everyone.allow(""); !ok {
			tooManyRequests(w, wait)
			return
		}
		next(w, r)
	}
}

// clientAddress is the caller's IP address, for rate limits only.
//
// Every Google proxy appends the address it was called from to X-Forwarded-For.
// Behind API Gateway the last entry is the gateway and the one before it is the
// caller. Entries further left can be typed in by the caller, so they are never
// used. That order still has to be confirmed on the live Gateway. If it is wrong,
// the budget for everyone together (anonymousFlood) is what limits abuse.
func clientAddress(r *http.Request) string {
	hops := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
	if len(hops) >= 2 {
		return strings.TrimSpace(hops[len(hops)-2])
	}
	if only := strings.TrimSpace(hops[0]); only != "" {
		return only
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
