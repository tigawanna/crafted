import { Logger, Injectable } from "@nestjs/common";
import { runAgentChat, type AgentChatInput } from "@repo/ai-chat/agent/run-agent-chat";
import type { StreamChunk } from "@tanstack/ai";

export type { AgentModelSettings, ChatRunParams } from "@repo/ai-chat/agent/types";

/** Everything the shared runner needs except the logger, which Nest supplies. */
export type StreamAgentChatInput = Omit<AgentChatInput, "logger">;

/**
 * Nest's seam around the shared agent loop (`@repo/ai-chat`). The loop itself
 * also runs in the browser and the desktop WebView; Nest only adds its logger.
 * The e2e suite overrides this provider to inspect each route's agent input.
 */
@Injectable()
export class AgentChatService {
  private readonly logger = new Logger("AI");

  streamAgentChat(input: StreamAgentChatInput): AsyncIterable<StreamChunk> {
    return runAgentChat({ ...input, logger: this.logger });
  }
}
