// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { emptyResumeLayout } from "@repo/isomorphic/resume/layout";
import { queryCollectionToolOutputSchema } from "@repo/isomorphic/agentic/tool-schemas/assistant-data";
import { useLocalToolDb } from "./local-tool-fixtures";
import { queryCollection } from "./local-collection-tools";
import { queryView } from "./local-collection-views";

const { context, insertJob, insertResume, insertSummary } = useLocalToolDb();

function seed() {
  insertJob("j1", { company: "Acme", title: "Backend Engineer", description: "Build Go services" });
  insertSummary("s1", "Backend engineer");
  insertResume("cv", 1, {
    name: "Backend CV",
    jobId: "j1",
    layout: { ...emptyResumeLayout(), summaries: ["s1"] },
  });
}

describe("query_collection views", () => {
  it("reads one résumé with only the sections named in fields", async () => {
    seed();
    const result = await queryView(context(), {
      collection: "resumeView",
      id: "cv",
      fields: ["summary"],
    });
    expect(queryCollectionToolOutputSchema.parse(result)).toEqual(result);
    expect(result.items[0]).toMatchObject({
      id: "cv",
      summary: [{ id: "s1", text: "Backend engineer" }],
    });
    expect(result.items[0]).not.toHaveProperty("experience");
  });

  it("reads one job with its linked résumés", async () => {
    seed();
    const result = await queryView(context(), { collection: "jobView", id: "j1" });
    expect(queryCollectionToolOutputSchema.parse(result)).toEqual(result);
    expect(result.items[0]).toMatchObject({ id: "j1", linkedResumeIds: ["cv"] });
  });

  it("lists résumés as flat rows without the layout JSON", () => {
    seed();
    const result = queryCollection(context(), {
      collection: "resume",
      where: [{ field: "jobId", value: "j1" }],
    });
    expect(result.items).toEqual([expect.objectContaining({ id: "cv", name: "Backend CV" })]);
    expect(result.items[0]).not.toHaveProperty("layout");
  });

  it("says how to find ids and names valid sections", async () => {
    await expect(queryView(context(), { collection: "resumeView" })).rejects.toThrow(
      /pass id\. Find ids with collection "resume"/,
    );
    seed();
    await expect(
      queryView(context(), { collection: "resumeView", id: "cv", fields: ["bio"] }),
    ).rejects.toThrow(/Unknown section bio on resumeView\. Sections: .*summary/);
  });
});
