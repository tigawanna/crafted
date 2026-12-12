import type { AiRouting } from "@repo/isomorphic/agentic/routing";
import type { ChatMiddleware, TokenUsage } from "@tanstack/ai";
import { createToolStats } from "./tool-stats.ts";
import type { ChatLogger } from "./types.ts";

function usageFields(usage: TokenUsage | undefined) {
  if (!usage) return {};
  const cachedTokens = usage.promptTokensDetails?.cachedTokens ?? 0;
  return {
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
    reasoningTokens: usage.completionTokensDetails?.reasoningTokens,
    cachedTokens,
    cacheWriteTokens: usage.promptTokensDetails?.cacheWriteTokens,
    cacheHitRatio: usage.promptTokens > 0 ? cachedTokens / usage.promptTokens : 0,
    costUsd: usage.cost,
  };
}

/**
 * Logs each model call and the run summary as JSON lines: tokens, cache hits,
 * cost, and tool numbers (tools sent, schema bytes, discovery and error calls).
 */
export function usageLogMiddleware({
  fields,
  logger,
}: {
  fields: { agent: string; model: string; userId: string; routing: AiRouting };
  logger: ChatLogger;
}): ChatMiddleware {
  const aiRun = {
    agent: fields.agent,
    model: fields.model,
    userId: fields.userId,
    routingMode: fields.routing.mode,
    providers: fields.routing.providers,
    maxOutputTokens: fields.routing.maxOutputTokens,
  };
  const tools = createToolStats();
  return {
    name: "openrouter-usage-log",
    onConfig(ctx, config) {
      // `beforeModel` fires once per model call with the tools that call sends
      // (lazy tools join the list once discovered).
      if (ctx.phase === "beforeModel") tools.modelCall({ tools: config.tools });
    },
    onChunk(_ctx, chunk) {
      if (chunk.type === "TOOL_CALL_START") tools.toolCall({ name: chunk.toolCallName });
    },
    onAfterToolCall(_ctx, info) {
      if (!info.ok) tools.toolError();
    },
    onUsage(ctx, usage) {
      logger.log(
        JSON.stringify({
          message: "AI model call finished",
          aiRun: {
            ...aiRun,
            threadId: ctx.threadId,
            iteration: ctx.iteration,
            ...usageFields(usage),
            ...tools.callFields(),
          },
        }),
      );
    },
    onFinish(ctx, info) {
      const fieldsForRun = {
        ...aiRun,
        threadId: ctx.threadId,
        iterations: ctx.iteration + 1,
        finishReason: info.finishReason,
        durationMs: info.duration,
        ...usageFields(info.usage),
        ...tools.runFields(),
      };
      if (info.finishReason === "length") {
        logger.warn(
          JSON.stringify({
            message: "AI run hit the output token cap; the reply was truncated",
            aiRun: fieldsForRun,
          }),
        );
        return;
      }
      logger.log(JSON.stringify({ message: "AI run finished", aiRun: fieldsForRun }));
    },
  };
}
