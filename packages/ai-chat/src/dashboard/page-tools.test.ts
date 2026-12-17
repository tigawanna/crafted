// @vitest-environment node
import { chatToolDefinitions } from "@repo/isomorphic/agentic/definitions/chat-tool-definitions";
import {
  pageAssistantToolDefinitions,
  toolsForPack,
} from "@repo/isomorphic/agentic/page-assistant-packs";
import { getPlaybook } from "@repo/isomorphic/agentic/playbooks";
import {
  DEFAULT_EVENT_SOURCED_SYSTEM_PROMPT,
  RESUME_TOOL_RULES,
} from "@repo/isomorphic/agentic/prompts/system-prompt";
import { playbookNameSchema } from "@repo/isomorphic/agentic/tool-schemas/resume/assistant";
import { describe, expect, it } from "vitest";
import { PAGE_CONTEXTS } from "./page-context";

const knownTools = new Set<string>(
  [...pageAssistantToolDefinitions, ...chatToolDefinitions].map((tool) => tool.name),
);

/** Every tool name a piece of prompt text mentions. */
function mentionedTools({ text }: { text: string }) {
  return [...new Set(text.match(/\b[a-z]+(?:_[a-z]+)+\b/g) ?? [])].filter((word) =>
    knownTools.has(word),
  );
}

describe("page prompts only name tools the page sends", () => {
  // A prompt that names a tool the model was not given ends in a failed call.
  for (const [routeId, page] of Object.entries(PAGE_CONTEXTS)) {
    it(routeId, () => {
      const sent = new Set<string>(toolsForPack(page.toolPack).map((tool) => tool.name));
      const text = [page.instructions, ...page.suggestions.map((s) => s.prompt)].join("\n");
      const missing = mentionedTools({ text }).filter((name) => !sent.has(name));
      expect(missing, `${page.toolPack} pack lacks tools its prompt names`).toEqual([]);
    });
  }
});

describe("résumé chat prompts only name résumé chat tools", () => {
  it("system prompt, tool rules and playbooks", () => {
    const sent = new Set<string>(chatToolDefinitions.map((tool) => tool.name));
    const playbooks = playbookNameSchema.options.map((name) => {
      const playbook = getPlaybook({ name });
      return [playbook.when, ...playbook.steps].join("\n");
    });
    const text = [DEFAULT_EVENT_SOURCED_SYSTEM_PROMPT, RESUME_TOOL_RULES, ...playbooks].join("\n");
    expect(mentionedTools({ text }).filter((name) => !sent.has(name))).toEqual([]);
  });
});
