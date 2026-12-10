import { Injectable } from "@nestjs/common";
import { resumeAgentInput, type ResumeChatInput } from "@repo/ai-chat/resume/run-resume-chat";
import type { StreamChunk } from "@tanstack/ai";
import { AgentChatService } from "./agent-chat.service.js";

@Injectable()
export class ResumeChatService {
  constructor(private readonly chat: AgentChatService) {}

  streamEventSourcedResumeAgentChat(
    input: ResumeChatInput & { abortController: AbortController },
  ): AsyncIterable<StreamChunk> {
    return this.chat.streamAgentChat(resumeAgentInput(input));
  }
}
