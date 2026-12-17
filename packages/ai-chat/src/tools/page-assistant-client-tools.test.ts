// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  pageAssistantToolDefinitions,
  toolsForPack,
} from "@repo/isomorphic/agentic/page-assistant-packs";
import { pageAssistantClientTools } from "@repo/ai-chat/tools/page-assistant-client-tools";

describe("page assistant tools", () => {
  it("asks before it changes a row, opens a résumé or runs upkeep", () => {
    const gated = pageAssistantClientTools
      .filter((tool) => tool.needsApproval)
      .map((tool) => tool.name)
      .sort();

    expect(gated).toEqual(["mutate_collection", "run_maintenance", "start_resume_for_job"]);
  });

  it("keeps résumé document edits off the bubble", () => {
    const names = pageAssistantToolDefinitions.map((definition) => definition.name);

    expect(
      names.filter((name) =>
        /^(upsert_|remove_from_resume|replace_|clone_|tailor_|set_summary|set_skills|set_contacts|set_links|set_notes|set_experience_bullets)/.test(
          name,
        ),
      ),
    ).toEqual([]);
  });

  it("sends only the pack for the page", () => {
    expect(toolsForPack("none").map((tool) => tool.name)).toEqual(["search_conversations"]);
    expect(toolsForPack("library").map((tool) => tool.name)).toEqual([
      "query_collection",
      "mutate_collection",
      "semantic_search",
      "search_conversations",
    ]);
    expect(toolsForPack("experience").map((tool) => tool.name)).toContain(
      "set_experience_title_bullets",
    );
    expect(toolsForPack("job").map((tool) => tool.name)).not.toContain(
      "set_experience_title_bullets",
    );
    expect(toolsForPack("job").map((tool) => tool.name)).toEqual(
      expect.arrayContaining(["ask_user", "start_first_resume", "query_collection"]),
    );
    expect(toolsForPack("resume-list").map((tool) => tool.name)).toContain("get_profile_overview");
    expect(toolsForPack("resume-list").map((tool) => tool.name)).not.toContain(
      "set_experience_title_bullets",
    );
  });

  it("reads through query_collection instead of overlapping list/get tools", () => {
    const retired =
      /^(list_(jobs|resumes|cover_letters)|get_(job|resume|cover_letter)|search_(library|application_answers))$/;
    for (const name of pageAssistantToolDefinitions.map((definition) => definition.name)) {
      expect(name).not.toMatch(retired);
    }
    for (const pack of ["library", "experience", "job", "resume-list", "cover-letter"] as const) {
      expect(toolsForPack(pack)[0]?.name).toBe("query_collection");
      expect(toolsForPack(pack).map((tool) => tool.name)).toContain("semantic_search");
    }
  });
});
