// Package resumes decides how many résumés a user may keep on the server.
//
// One credit is one résumé held right now, not one résumé ever created:
// deleting a résumé frees its credit, and editing one is always free. Only rows
// of the `resume` collection count. Bullets, skills, projects and the rest are
// a library shared by all of a user's résumés; they carry no résumé id.
package resumes

// Collection is the sync collection whose rows use up credits.
const Collection = "resume"

// DefaultLimit applies to every premium plan not listed in tierLimits.
const DefaultLimit = 20

// tierLimits maps user_entitlement.tier to how many résumés it allows.
var tierLimits = map[string]int{
	"pro": DefaultLimit,
	"max": 40,
}

// Usage is a user's credit balance, as shown to clients.
type Usage struct {
	Used  int `json:"used"`
	Limit int `json:"limit"`
}

// LimitFor returns the résumé limit of a plan; tier is nil when it has no name.
func LimitFor(tier *string) int {
	if tier != nil {
		if limit, ok := tierLimits[*tier]; ok {
			return limit
		}
	}
	return DefaultLimit
}
