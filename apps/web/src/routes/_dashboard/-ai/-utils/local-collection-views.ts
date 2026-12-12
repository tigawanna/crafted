/**
 * The read-only views of `query_collection` (plan 04-02 §2): one assembled,
 * nested record by id. They reuse the `get_resume` / `get_job` readers, so a
 * view and the old tool always agree while both exist.
 */
import type { LocalToolContext } from "@/features/agentic-tools/definitions/tool-context";
import type { ViewCollection } from "@repo/isomorphic/agentic/tool-schemas/assistant-data";
import { resumeViewSectionSchema } from "@repo/isomorphic/agentic/tool-schemas/resume/view";
import { getLocalJob } from "./local-job-tools";
import { getLocalResume } from "./local-resume-tools";

type ViewInput = { collection: ViewCollection; id?: string; fields?: ReadonlyArray<string> };

const LIST_FROM: Record<ViewCollection, string> = { resumeView: "resume", jobView: "job" };

/** `fields` on `resumeView` names sections; anything else is a mistake the model can fix. */
function resumeSections({ fields }: { fields: ReadonlyArray<string> | undefined }) {
  if (!fields) return undefined;
  const valid = resumeViewSectionSchema.options;
  const unknown = fields.filter((field) => !valid.some((section) => section === field));
  if (unknown.length > 0) {
    throw new Error(
      `Unknown section ${unknown.join(", ")} on resumeView. Sections: ${valid.join(", ")}.`,
    );
  }
  return valid.filter((section) => fields.includes(section));
}

function pickTop({
  record,
  fields,
}: {
  record: object;
  fields: ReadonlyArray<string> | undefined;
}) {
  if (!fields) return { ...record };
  const entries = Object.entries(record);
  return Object.fromEntries(entries.filter(([key]) => key === "id" || fields.includes(key)));
}

async function viewRecord(context: LocalToolContext, input: ViewInput & { id: string }) {
  switch (input.collection) {
    case "resumeView": {
      const sections = resumeSections({ fields: input.fields });
      const { resume } = getLocalResume(context, { resumeId: input.id, sections });
      return { ...resume };
    }
    case "jobView": {
      const { job } = await getLocalJob(context, { jobId: input.id });
      return pickTop({ record: job, fields: input.fields });
    }
  }
}

export async function queryView(context: LocalToolContext, input: ViewInput) {
  if (!input.id) {
    throw new Error(
      `${input.collection} reads one record: pass id. Find ids with collection "${LIST_FROM[input.collection]}".`,
    );
  }
  const item = await viewRecord(context, { ...input, id: input.id });
  return { collection: input.collection, items: [item], total: 1, nextOffset: null };
}
