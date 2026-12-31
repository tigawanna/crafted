/* Says in a few words what an agent's tool call did, for the status bar. */
import type { AgentCall } from "../agents-client";

const NOUNS: Record<string, string> = {
  resume: "résumé",
  job: "job",
  coverLetter: "cover letter",
  applicationAnswer: "application answers",
  assistantSkill: "assistant skill",
  resumeSummary: "summary",
  resumeExperience: "experience",
  resumeExperienceBullet: "experience",
  resumeEducation: "education",
  resumeEducationBullet: "education",
  resumeProject: "projects",
  resumeSkill: "skills",
  resumeSkillGroup: "skills",
  resumeContact: "contacts",
  resumeLink: "links",
  resumeNote: "notes",
  resumeTalk: "talks",
  resumeLanguage: "languages",
  resumeCertification: "certifications",
  resumeVolunteer: "volunteering",
};

const VERBS: Record<string, string> = { insert: "Added", update: "Edited", delete: "Deleted" };

/** "claude-code" → "Claude Code". An agent that gave no name is "Agent". */
export function agentName({ client }: { client: string }): string {
  const words = client.split(/[\s_-]+/).filter(Boolean);
  if (words.length === 0) return "Agent";
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}

export function describeCall({ call }: { call: AgentCall }): string {
  if (call.outcome === "finished") return `Finished: ${call.message}`;
  if (call.outcome === "refused") return "Had a change refused";
  if (call.writes.length === 0) return "Reading your library";
  if (call.writes.some((write) => write.collection === "resume" && write.type === "insert")) {
    return "Created a résumé";
  }
  const types = new Set(call.writes.map((write) => write.type));
  const [type = "update"] = types;
  const verb = types.size === 1 ? (VERBS[type] ?? "Edited") : "Edited";
  // A résumé's own row changes with almost every edit to it; name the content instead.
  const nouns = [...new Set(call.writes.map((write) => NOUNS[write.collection] ?? "library"))];
  const content = nouns.length > 1 ? nouns.filter((noun) => noun !== "résumé") : nouns;
  const more = content.length > 2 ? ` +${content.length - 2}` : "";
  return `${verb} ${content.slice(0, 2).join(", ")}${more}`;
}
