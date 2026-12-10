/**
 * The tables the desktop app keeps in its local SQLite file, one per synced
 * app collection. Each export name is the collection id (`resumeExperience`),
 * so the desktop maps an event's collection straight to its table.
 *
 * `drizzle.desktop.config.ts` generates the desktop migrations from this file
 * only, and `scripts/desktop-schema/manifest.ts` writes the field → column map
 * the Go store reads. Run `pnpm --filter @repo/db db:generate:desktop` after
 * changing any of these tables.
 */
export { applicationAnswer } from "./schema/application-answer-schema.ts";
export { assistantSkill } from "./schema/assistant-skill-schema.ts";
export { coverLetter } from "./schema/cover-letter-schema.ts";
export { job } from "./schema/job-schema.ts";
export { savedProject } from "./schema/saved-project-schema.ts";
export { resume } from "./schema/resume/resume.ts";
export {
  resumeAiChat,
  resumeAiConversation,
  resumeAiMessage,
} from "./schema/resume/resume-ai-chat.ts";
export { resumeCertification } from "./schema/resume/resume-certification.ts";
export { resumeContact } from "./schema/resume/resume-contact.ts";
export { resumeEducation, resumeEducationBullet } from "./schema/resume/resume-education.ts";
export { resumeExperience, resumeExperienceBullet } from "./schema/resume/resume-experience.ts";
export { resumeLanguage } from "./schema/resume/resume-language.ts";
export { resumeLink } from "./schema/resume/resume-link.ts";
export { resumeNote } from "./schema/resume/resume-note.ts";
export { resumeProject } from "./schema/resume/resume-project.ts";
export { resumeSkill, resumeSkillGroup } from "./schema/resume/resume-skill.ts";
export { resumeSummary } from "./schema/resume/resume-summary.ts";
export { resumeTalk } from "./schema/resume/resume-talk.ts";
export { resumeVolunteer } from "./schema/resume/resume-volunteer.ts";
