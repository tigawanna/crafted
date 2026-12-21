// Plays the outside agent: saves a job, searches the library by meaning and
// saves a tailored résumé, all through the desktop app's MCP tools. Each call
// and its real result go to ../../src/desktop/agent-calls.json for the video.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { callTool, connect } from "./mcp-client.mjs";
import { job, searchQuery } from "./library.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const record = [];

async function call({ name, args }) {
  const result = await callTool({ name, args });
  record.push({ name, args, result });
  return result;
}

const rows = async ({ collection }) =>
  (
    await callTool({
      name: "query_collection",
      args: { collection, orderBy: [{ field: "sortOrder" }] },
    })
  ).rows;

await connect();
const { jobId } = await call({ name: "save_job", args: job });
const { hits } = await call({
  name: "semantic_search",
  args: { query: searchQuery, collections: ["resumeExperienceBullet"], limit: 4 },
});

// Pick the hits per experience, best first, then fill each experience up to
// two bullets with the rest of its bullets in library order.
const experiences = await rows({ collection: "resumeExperience" });
const bullets = await rows({ collection: "resumeExperienceBullet" });
const hitIds = hits.map((hit) => hit.key);
const picks = experiences.map((experience) => {
  const own = bullets.filter((bullet) => bullet.experienceId === experience.id);
  const ranked = [
    ...hitIds.filter((id) => own.some((bullet) => bullet.id === id)),
    ...own.map((bullet) => bullet.id).filter((id) => !hitIds.includes(id)),
  ];
  return { id: experience.id, bulletIds: ranked.slice(0, experience.sortOrder === 0 ? 3 : 2) };
});

const ids = async ({ collection }) => (await rows({ collection })).map((row) => row.id);
await call({
  name: "save_resume",
  args: {
    name: "Backend – Sample Fintech",
    fullName: "Amara Okafor",
    headline: "Backend Engineer, Payments",
    jobId,
    summaryText:
      "Backend engineer with six years of Node.js and Postgres, most recently on money-moving systems: queues with retries and reconciliation jobs.",
    experiences: picks,
    skillGroups: [
      { name: "Backend", skills: ["Node.js", "NestJS", "Postgres", "Redis"] },
      { name: "Tools", skills: ["Docker", "GitHub Actions"] },
    ],
    education: await ids({ collection: "resumeEducation" }),
    projects: await ids({ collection: "resumeProject" }),
    contacts: await ids({ collection: "resumeContact" }),
    links: await ids({ collection: "resumeLink" }),
  },
});

// Hits carry the matched text, so the video shows what was found.
const out = join(here, "../../src/desktop/agent-calls.json");
writeFileSync(out, `${JSON.stringify(record, null, 2)}\n`);
console.log("wrote", out);
