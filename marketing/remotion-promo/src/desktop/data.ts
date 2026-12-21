// Values for the desktop cut. Every string comes from the throwaway library in
// capture/desktop-app/ (library.mjs) or from the real MCP calls agent.mjs made
// against the running app (agent-calls.json).
import callsJson from "./agent-calls.json";

// The fields the video reads. Annotating (not casting) makes TypeScript check
// that the recorded JSON really has this shape.
type AgentCall = {
  readonly name: string;
  readonly args: {
    readonly title?: string;
    readonly company?: string;
    readonly query?: string;
    readonly fullName?: string;
    readonly headline?: string;
  };
  readonly result: {
    readonly jobId?: string;
    readonly resumeId?: string;
    readonly hits?: readonly { readonly title: string }[];
  };
};
const calls: readonly AgentCall[] = callsJson;

const byName = ({ name }: { name: string }) => {
  const call = calls.find((entry) => entry.name === name);
  if (!call) throw new Error(`agent-calls.json has no ${name} call`);
  return call;
};

const saveJob = byName({ name: "save_job" });
const search = byName({ name: "semantic_search" });
const saveResume = byName({ name: "save_resume" });

const short = ({ id }: { id: string }) => `${id.slice(0, 8)}…`;

/** The three tool calls, as the agent sent them and the app answered. */
export const agentCalls = [
  {
    tool: "save_job",
    args: [`title: "${saveJob.args.title}"`, `company: "${saveJob.args.company}"`],
    result: [`jobId: ${short({ id: saveJob.result.jobId ?? "" })}`],
  },
  {
    tool: "semantic_search",
    args: [`query: "${search.args.query}"`],
    result: (search.result.hits ?? []).slice(0, 2).map((hit) => `“${hit.title}”`),
  },
  {
    tool: "save_resume",
    args: [`fullName: "${saveResume.args.fullName}"`, `headline: "${saveResume.args.headline}"`],
    result: [`route: /resumes/${short({ id: saveResume.result.resumeId ?? "" })}`],
  },
] as const;

/** Rows from the library, for the opening. */
export const libraryRows = [
  { collection: "resumeExperience", text: "Sample Logistics Co. · Backend Engineer" },
  { collection: "resumeExperienceBullet", text: "Moved nightly batch jobs to a queue…" },
  { collection: "resumeExperienceBullet", text: "Added a daily reconciliation job…" },
  { collection: "resumeSkill", text: "Postgres" },
  { collection: "resumeProject", text: "ledger-lite" },
  { collection: "job", text: "Backend Engineer, Payments" },
] as const;

export const paletteQuery = "when things break at night";
