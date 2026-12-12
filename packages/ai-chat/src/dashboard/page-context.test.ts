// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildPageBlock } from "@repo/isomorphic/agentic/prompts/dashboard-system-prompt";

describe("page assistant registry", () => {
  it("tells the model the page, the focus id, and to call a tool first", () => {
    const block = buildPageBlock({
      label: "Job",
      summary: "One tracked job is open.",
      instructions: "",
      pathname: "/jobs/job-1",
      focus: { collection: "job", id: "job-1", title: "Acme · Engineer" },
      conversationStartedOn: "Notes",
    });

    expect(block).toContain("You are on Job");
    expect(block).toContain("job-1");
    expect(block).toContain("Call a tool before you state a field value.");
    expect(block).toContain("started on Notes");
  });
});
