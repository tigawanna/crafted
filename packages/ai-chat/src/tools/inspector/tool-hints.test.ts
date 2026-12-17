// @vitest-environment node
import { toolsForPack } from "@repo/isomorphic/agentic/page-assistant-packs";
import { toolDefinition } from "@tanstack/ai";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { seedToolInput } from "./seed-input.ts";
import { describeTool, inspectPageTools } from "./tool-info.ts";
import { toolHints } from "./tool-hints.ts";
import type { ToolRun } from "./trace-store.ts";

const vague = toolDefinition({
  name: "vague_tool",
  description: "Does stuff.",
  inputSchema: z.object({ text: z.string(), count: z.number(), tags: z.array(z.string()) }),
});

const tidy = toolDefinition({
  name: "tidy_tool",
  description:
    "Looks up one saved job by id when the user names a job. Returns its title, company and status.",
  inputSchema: z.object({
    id: z.string().max(64).describe("The job's id from query_collection."),
    limit: z.number().int().min(1).max(20).describe("How many to return."),
  }),
  outputSchema: z.object({ title: z.string() }),
  metadata: { annotations: { readOnlyHint: true } },
});

function run(fields: Partial<ToolRun>): ToolRun {
  return { id: "r", tool: "t", source: "model", startedAt: 0, args: {}, ok: true, ...fields };
}

describe("tool hints", () => {
  it("flags a vague description and a loose schema", () => {
    const messages = toolHints({ tool: describeTool({ tool: vague, origin: "pack" }), runs: [] })
      .map((hint) => hint.message)
      .join("\n");
    expect(messages).toMatch(/Description is 11 chars/);
    expect(messages).toMatch(/3 of 3 fields have no description/);
    expect(messages).toMatch(/Free-form strings.*text/);
    expect(messages).toMatch(/Numbers with no range: count/);
    expect(messages).toMatch(/Arrays with no maxItems: tags/);
  });

  it("stays quiet for a tidy tool", () => {
    const hints = toolHints({ tool: describeTool({ tool: tidy, origin: "pack" }), runs: [] });
    expect(hints).toEqual([]);
  });

  it("flags slow, large and failing runs", () => {
    const tool = describeTool({ tool: tidy, origin: "pack" });
    const messages = toolHints({
      tool,
      runs: [
        run({ durationMs: 4200, outputChars: 20_000 }),
        run({ durationMs: 10, ok: false, error: "boom" }),
      ],
    }).map((hint) => hint.message);
    expect(messages[0]).toMatch(/slowest of 2 runs took 4200 ms/);
    expect(messages[1]).toMatch(/Large output: up to 20000 chars/);
    expect(messages[2]).toMatch(/1 of 2 runs failed .*boom/);
  });
});

describe("tool info", () => {
  it("lists the page's pack first and the rest as attachable", () => {
    const { page, others } = inspectPageTools({ pack: "library", attached: ["save_job"] });
    expect(page.map((tool) => tool.name)).toEqual(toolsForPack("library").map((tool) => tool.name));
    expect(page.find((tool) => tool.name === "semantic_search")?.executor).toBeDefined();
    expect(others.find((tool) => tool.name === "save_job")?.origin).toBe("attached");
    expect(others.some((tool) => tool.name === "query_collection")).toBe(false);
  });

  it("seeds required fields from the schema", () => {
    const tool = describeTool({ tool: tidy, origin: "pack" });
    expect(JSON.parse(seedToolInput({ schema: tool.inputSchema }))).toEqual({ id: "", limit: 1 });
  });
});
