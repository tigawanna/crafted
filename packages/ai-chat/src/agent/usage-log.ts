import type { AiRouting } from "@repo/isomorphic/agentic/routing";
import type { ChatMiddleware, TokenUsage } from "@tanstack/ai";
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

/** Logs each model call and the run summary (tokens, cache hits, cost) as JSON lines. */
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
  return {
    name: "openrouter-usage-log",
    onUsage(ctx, usage) {
      logger.log(
        JSON.stringify({
          message: "AI model call finished",
          aiRun: {
            ...aiRun,
            threadId: ctx.threadId,
            iteration: ctx.iteration,
            ...usageFields(usage),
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
