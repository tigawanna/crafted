/**
 * Inspector sources for the two chats: the dashboard bubble (the page's
 * pack, plus anything attached) and the résumé editor's chat (every résumé
 * tool, always sent).
 */
import { chatToolDefinitions } from "@repo/isomorphic/agentic/definitions/chat-tool-definitions";
import {
  pageAssistantToolDefinitions,
  type PageToolPack,
} from "@repo/isomorphic/agentic/page-assistant-packs";
import { hostToolsForPack } from "../app-settings/host-tools.ts";
import type { Tool } from "@tanstack/ai";
import { eventSourcedResumeAiClientTools } from "../client-tools.ts";
import { pageAssistantClientTools } from "../page-assistant-client-tools.ts";
import type { DashboardToolContext, LocalToolContext } from "../tool-context.ts";
import { getAttachedTools } from "./attached-tools.ts";
import { extraToolDefinitions } from "./extra-tools.ts";
import type { InspectorSource } from "./source-store.ts";

function uniqueByName({ tools }: { tools: ReadonlyArray<Tool> }) {
  const seen = new Set<string>();
  return tools.filter((tool) => {
    if (seen.has(tool.name)) return false;
    seen.add(tool.name);
    return true;
  });
}

export function dashboardInspectorSource({
  label,
  pack,
  context,
  onAsk,
}: {
  label: string;
  pack: PageToolPack;
  context: DashboardToolContext;
  onAsk: InspectorSource["onAsk"];
}): InspectorSource {
  const sent = [
    ...hostToolsForPack({ pack }),
    ...extraToolDefinitions({ pack, names: getAttachedTools() }),
  ];
  const sentNames = new Set(sent.map((tool) => tool.name));
  return {
    id: "dashboard",
    label: `${label} · ${pack}`,
    sent,
    others: uniqueByName({
      tools: pageAssistantToolDefinitions.filter((tool) => !sentNames.has(tool.name)),
    }),
    executors: pageAssistantClientTools,
    context,
    attachable: true,
    onAsk,
  };
}

export function resumeInspectorSource({
  context,
  onAsk,
}: {
  context: LocalToolContext;
  onAsk: InspectorSource["onAsk"];
}): InspectorSource {
  return {
    id: "resume",
    label: "Résumé chat",
    sent: chatToolDefinitions,
    others: [],
    executors: eventSourcedResumeAiClientTools,
    context,
    attachable: false,
    onAsk,
  };
}
