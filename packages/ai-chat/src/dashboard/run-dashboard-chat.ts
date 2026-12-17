/** The dashboard page assistant (route `dashboard-assistant`). */
import type { PageToolPack } from "@repo/isomorphic/agentic/definitions/page-tool-pack";
import {
  buildDashboardSystemPrompt,
  type DashboardPagePrompt,
} from "@repo/isomorphic/agentic/prompts/dashboard-system-prompt";
import type { StreamChunk } from "@tanstack/ai";
import { clearToolResults, composeStrategies, evictOldest } from "@tanstack/ai-compaction";
import { runAgentChat, type AgentChatInput } from "../agent/run-agent-chat.ts";
import { hostToolsForPack } from "../tools/app-settings/host-tools.ts";
import { extraToolDefinitions } from "../tools/inspector/extra-tools.ts";
import type { AgentModelSettings, ChatRunHost, ChatRunParams } from "../agent/types.ts";

const MAX_AGENT_ITERATIONS = 18;
const CONTEXT_BUDGET_TOKENS = 100_000;

export type DashboardChatInput = ChatRunParams &
  AgentModelSettings &
  ChatRunHost & {
    slopGuard?: boolean;
    today: string;
    skillInstructions?: string;
    page: DashboardPagePrompt & { toolPack: PageToolPack };
    /** Dev tool inspector: tools attached by hand, sent besides the page's pack. */
    inspectorTools?: ReadonlyArray<string>;
  };

/** The agent settings for this route; tests inspect this seam. */
export function dashboardAgentInput<Input extends DashboardChatInput>(input: Input) {
  return {
    ...input,
    agent: "dashboard",
    systemPrompt: buildDashboardSystemPrompt({
      slopGuard: input.slopGuard,
      today: input.today,
      skillInstructions: input.skillInstructions,
      page: input.page,
    }),
    tools: [
      ...hostToolsForPack({ pack: input.page.toolPack }),
      ...extraToolDefinitions({ pack: input.page.toolPack, names: input.inspectorTools ?? [] }),
    ],
    maxIterations: MAX_AGENT_ITERATIONS,
    compaction: {
      maxTokens: CONTEXT_BUDGET_TOKENS,
      strategy: composeStrategies(clearToolResults(), evictOldest()),
    },
  } satisfies Omit<AgentChatInput, "logger">;
}

export function runDashboardChat(
  input: DashboardChatInput & Pick<AgentChatInput, "logger">,
): AsyncIterable<StreamChunk> {
  return runAgentChat(dashboardAgentInput(input));
}
