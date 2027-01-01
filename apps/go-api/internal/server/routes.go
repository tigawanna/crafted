package server

import (
	"net/http"
	"time"

	"github.com/tigawanna/crafted/apps/go-api/internal/account"
)

// route is one line of the API: its method and path, and who may call it.
// Exactly one of the three handlers is set.
//
// api/openapi.yaml describes the same list for the Gateway and the web client,
// and TestRoutesMatchSpec fails when the two differ.
type route struct {
	pattern string
	// public runs for anyone, and never learns who is asking.
	public http.HandlerFunc
	// user needs a signed-in account that is not banned.
	user userHandler
	// admin also needs the admin role.
	admin userHandler
	// perMinute is this route's request budget; 0 means requestsPerMinute.
	perMinute int
}

func (s *Server) routes() []route {
	return []route{
		{pattern: "GET /api/sync/access", user: s.access},
		{pattern: "GET /api/sync/events", user: s.pull},
		{pattern: "POST /api/sync/events", user: s.push},

		{pattern: "POST /api/auth/desktop/code", user: s.desktopCode, perMinute: 10},
		{pattern: "POST /api/auth/desktop/token", public: s.desktopToken, perMinute: 20},

		{pattern: "POST /api/waitlist", public: s.joinWaitlist, perMinute: 5},
		{pattern: "POST /api/waitlist/claim", user: s.claimWaitlist, perMinute: 5},

		{pattern: "GET /api/credits", user: premiumOnly(s.credits)},
		{pattern: "POST /api/credits/checks", user: premiumOnly(s.checkCredits)},
		{pattern: "GET /api/credits/ledger", user: premiumOnly(s.creditLedger)},

		{pattern: "GET /api/public-resumes/{id}", public: s.publicResume},
		{pattern: "GET /api/public-resumes/mine", user: s.myPublicResume},
		{pattern: "POST /api/public-resumes", user: s.publishResume},
		{pattern: "POST /api/public-resumes/unpublish", user: s.unpublishResume},
		{pattern: "GET /api/public-resumes", admin: s.listPublicResumes},
		{pattern: "PATCH /api/public-resumes/{id}", admin: s.renamePublicResume},
		{pattern: "POST /api/public-resumes/{id}/unpublish", admin: s.unpublishAnyResume},

		{pattern: "GET /api/admin/stats", admin: s.adminStats},
		{pattern: "GET /api/admin/users", admin: s.adminUsers},

		{pattern: "GET /api/admin/waitlist", admin: s.adminWaitlist},
		{pattern: "GET /api/admin/waitlist/stats", admin: s.adminWaitlistStats},
		{pattern: "GET /api/admin/waitlist/export", admin: s.exportWaitlist},
		{pattern: "PATCH /api/admin/waitlist/entries/{id}", admin: s.updateWaitlistEntry},

		{pattern: "GET /api/admin/credits/{userId}", admin: s.adminWallet},
		{pattern: "GET /api/admin/credits/{userId}/ledger", admin: s.adminLedger},
		{pattern: "POST /api/admin/credits/{userId}/grants", admin: s.grantCredits},
		{pattern: "PATCH /api/admin/credits/{userId}", admin: s.adjustCredits},

		{pattern: "GET /api/admin/events", admin: s.adminEvents},
		{pattern: "GET /api/admin/events/collections", admin: s.adminEventCollections},
		{pattern: "GET /api/admin/events/users", admin: s.adminEventUsers},

		{pattern: "POST /api/admin/event-log/squash", admin: s.squash},

		{pattern: "GET /api/admin/tables", admin: s.adminTables},
		{pattern: "GET /api/admin/tables/{table}", admin: s.adminTable},
		{pattern: "GET /api/admin/tables/{table}/truncate", admin: s.previewTruncate},
		{pattern: "POST /api/admin/tables/{table}/truncate", admin: s.truncateAdminTable},
		{pattern: "GET /api/admin/tables/{table}/rows/{rowKey}", admin: s.adminRow},
		{pattern: "PATCH /api/admin/tables/{table}/rows/{rowKey}", admin: s.updateAdminRow},
		{pattern: "DELETE /api/admin/tables/{table}/rows/{rowKey}", admin: s.deleteAdminRow},
	}
}

// handler puts the checks a route asks for in front of it.
func (s *Server) handler(route route) http.HandlerFunc {
	perMinute := route.perMinute
	if perMinute == 0 {
		perMinute = requestsPerMinute
	}
	// Every route gets its own limiter, as in Nest, so that a page that loads
	// many lists, or a long first sync, does not block the user's other calls.
	budget := newLimiter(perMinute, time.Minute)
	switch {
	case route.public != nil:
		return s.open(budget, route.public)
	case route.admin != nil:
		return s.signedIn(budget, adminOnly(route.admin))
	default:
		return s.signedIn(budget, route.user)
	}
}

func adminOnly(next userHandler) userHandler {
	return func(w http.ResponseWriter, r *http.Request, user account.Account) {
		if !user.HasRole("admin") {
			writeError(w, http.StatusForbidden, "Admin access required", "")
			return
		}
		next(w, r, user)
	}
}
