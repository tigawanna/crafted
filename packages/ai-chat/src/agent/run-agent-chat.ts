/**
 * The shared agent loop: one TanStack `chat()` call with the user's model
 * connection, a system prompt, tool definitions and optional compaction.
 * The browser and the desktop WebView call it directly; there is no server
 * chat route. The client tools run wherever the chat client runs.
 */
import { DEFAULT_AI_ROUTING, modelAuthor } from "@repo/isomorphic/agentic/routing";
import {
  chat,
  maxIterations,
  type ChatMiddleware,
  type StreamChunk,
  type Tool,
} from "@tanstack/ai";
import { withCompaction, type CompactionOptions } from "@tanstack/ai-compaction";
import type { OpenRouterSystemPromptMetadata } from "@tanstack/ai-openrouter";
import { buildOpenRouterModelOptions, buildTextAdapter } from "../openrouter/adapter.ts";
import type { AgentModelSettings, ChatLogger, ChatRunHost, ChatRunParams } from "./types.ts";
import { getAgentTraceSink } from "./trace/sink.ts";
import { toolErrorMiddleware } from "./tool-errors/tool-error-middleware.ts";
import { agentTraceMiddleware } from "./trace/trace-middleware.ts";
import { usageLogMiddleware } from "./usage-log.ts";

/** Model authors whose prompt caching needs an explicit cache marker. */
const EXPLICIT_CACHE_AUTHORS = new Set(["anthropic", "google"]);

export type AgentChatInput = ChatRunParams &
  AgentModelSettings &
  ChatRunHost & {
    agent: string;
    systemPrompt: string;
    tools: ReadonlyArray<Tool>;
    maxIterations: number;
    compaction?: CompactionOptions;
    logger: ChatLogger;
  };

function compactionMiddleware({
  input,
  compaction,
}: {
  input: AgentChatInput;
  compaction: CompactionOptions;
}): ChatMiddleware {
  return withCompaction({
    ...compaction,
    onCompact: (info) => {
      input.logger.log(
        JSON.stringify({
          message: "AI context compacted",
          aiCompaction: {
            agent: input.agent,
            threadId: input.threadId,
            maxTokens: compaction.maxTokens,
            ...info,
          },
        }),
      );
      compaction.onCompact?.(info);
    },
  });
}

export function runAgentChat(input: AgentChatInput): AsyncIterable<StreamChunk> {
  const model = input.model ?? "";
  const routing = input.routing ?? DEFAULT_AI_ROUTING;
  const middleware: ChatMiddleware[] = [
    usageLogMiddleware({
      fields: { agent: input.agent, model, userId: input.userId, routing },
      logger: input.logger,
    }),
    toolErrorMiddleware(),
  ];
  // Desktop only: the host registers a sink (Go telemetry); the web has none.
  // First in the list, so it sees every chunk before another middleware can
  // drop or rewrite one.
  const traceSink = getAgentTraceSink();
  if (traceSink) {
    middleware.unshift(agentTraceMiddleware({ agent: input.agent, model, sink: traceSink }));
  }
  if (input.compaction) {
    middleware.push(compactionMiddleware({ input, compaction: input.compaction }));
  }
  return chat({
    adapter: buildTextAdapter({
      apiKey: input.apiKey,
      model: input.model,
      frontendOrigin: input.frontendOrigin,
    }),
    messages: input.messages,
    threadId: input.threadId,
    runId: input.runId,
    parentRunId: input.parentRunId,
    resume: input.resume,
    abortController: input.abortController,
    systemPrompts: [
      EXPLICIT_CACHE_AUTHORS.has(modelAuthor(model))
        ? {
            content: input.systemPrompt,
            metadata: {
              cache_control: { type: "ephemeral" },
            } satisfies OpenRouterSystemPromptMetadata,
          }
        : input.systemPrompt,
    ],
    modelOptions: buildOpenRouterModelOptions({
      routing,
      threadId: input.threadId,
      userId: input.userId,
    }),
    tools: [...input.tools],
    lazyToolsConfig: { includeDescription: "first-sentence" },
    agentLoopStrategy: maxIterations(input.maxIterations),
    middleware,
  });
}
