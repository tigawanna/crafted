/**
 * Tools attached in the dev inspector that the page's pack lacks. Kept apart
 * from the inspector's UI helpers so the chat runner imports only definitions.
 */
import {
  pageAssistantToolDefinitions,
  toolsForPack,
  type PageToolPack,
} from "@repo/isomorphic/agentic/page-assistant-packs";
import type { Tool } from "@tanstack/ai";

/** Definitions the page assistant can send, minus those already in `pack`. */
export function extraToolDefinitions({
  pack,
  names,
}: {
  pack: PageToolPack;
  names: ReadonlyArray<string>;
}): ReadonlyArray<Tool> {
  const inPack = new Set(toolsForPack(pack).map((tool) => tool.name));
  const wanted = new Set(names);
  const seen = new Set<string>();
  return pageAssistantToolDefinitions.filter((tool) => {
    if (inPack.has(tool.name) || !wanted.has(tool.name) || seen.has(tool.name)) return false;
    seen.add(tool.name);
    return true;
  });
}
