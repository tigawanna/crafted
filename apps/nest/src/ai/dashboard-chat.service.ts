import { Injectable } from "@nestjs/common";
import {
  dashboardAgentInput,
  type DashboardChatInput,
} from "@repo/ai-chat/dashboard/run-dashboard-chat";
import type { StreamChunk } from "@tanstack/ai";
import { AgentChatService } from "./agent-chat.service.js";

@Injectable()
export class DashboardChatService {
  constructor(private readonly chat: AgentChatService) {}

  streamDashboardAgentChat(
    input: DashboardChatInput & { abortController: AbortController },
  ): AsyncIterable<StreamChunk> {
    return this.chat.streamAgentChat(dashboardAgentInput(input));
  }
}
