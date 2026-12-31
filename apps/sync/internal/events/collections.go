package events

// resetCollection marks that an admin rebuilt a user's log. Clients may not
// write it and never receive it; it changes the backendId they see instead.
const resetCollection = "__sync_reset__"

// localOnly collections stay on the device. Clients that push them anyway get
// a confirmation, so the events leave their queue, but nothing is stored.
var localOnly = []string{"resumeAiChat", "resumeAiConversation", "resumeAiMessage"}

// synced lists the collections this server stores. It must match
// tablesByCollection in apps/nest/src/admin/tables/admin-table-registry.ts,
// minus localOnly; collections_test.go fails when they differ.
var synced = map[string]bool{
	"resume":                 true,
	"resumeExperience":       true,
	"resumeExperienceBullet": true,
	"resumeEducation":        true,
	"resumeEducationBullet":  true,
	"resumeSkillGroup":       true,
	"resumeSkill":            true,
	"resumeContact":          true,
	"resumeProject":          true,
	"resumeSummary":          true,
	"resumeNote":             true,
	"resumeLink":             true,
	"resumeLanguage":         true,
	"resumeCertification":    true,
	"resumeVolunteer":        true,
	"resumeTalk":             true,
	"savedProject":           true,
	"job":                    true,
	"coverLetter":            true,
	"applicationAnswer":      true,
	"assistantSkill":         true,
}
