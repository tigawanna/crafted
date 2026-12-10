/** The résumé workbench agent (route `event-sourced-resume-tailor`). */
import { chatToolDefinitions } from "@repo/isomorphic/agentic/definitions/chat-tool-definitions";
import {
  buildEventSourcedSystemPrompt,
  type ActiveJobContext,
} from "@repo/isomorphic/agentic/prompts/system-prompt";
import type { StreamChunk } from "@tanstack/ai";
import { runAgentChat, type AgentChatInput } from "../agent/run-agent-chat.ts";
import type { AgentModelSettings, ChatRunHost, ChatRunParams } from "../agent/types.ts";

const MAX_AGENT_ITERATIONS = 16;

export type ResumeChatInput = ChatRunParams &
  AgentModelSettings &
  ChatRunHost & {
    resumeId: string;
    activeResumeId?: string | null;
    activeJob?: ActiveJobContext;
    systemPrompt?: string;
    slopGuard?: boolean;
    skillInstructions?: string;
  };

/** The agent settings for this route; Nest's tests inspect this seam. */
export function resumeAgentInput<Input extends ResumeChatInput>(input: Input) {
  return {
    ...input,
    agent: "resume",
    systemPrompt: buildEventSourcedSystemPrompt({
      instructions: input.systemPrompt ?? "",
      resumeId: input.resumeId,
      activeResumeId: input.activeResumeId,
      activeJob: input.activeJob,
      slopGuard: input.slopGuard,
      skillInstructions: input.skillInstructions,
    }),
    tools: chatToolDefinitions,
    maxIterations: MAX_AGENT_ITERATIONS,
  } satisfies Omit<AgentChatInput, "logger">;
}

export function runResumeChat(
  input: ResumeChatInput & Pick<AgentChatInput, "logger">,
): AsyncIterable<StreamChunk> {
  return runAgentChat(resumeAgentInput(input));
}
