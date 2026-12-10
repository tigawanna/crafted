/**
 * Runs a chat route inside the page instead of on Nest. The chat client hands
 * the `stream()` adapter the same AG-UI `RunAgentInput` it would POST to Nest,
 * so it goes through the same `chatParamsFromRequestBody` parsing Nest uses
 * and the runner sees identical inputs.
 */
import { chatParamsFromRequestBody, type StreamChunk } from "@tanstack/ai";
import type { ChatRunParams } from "../agent/types.ts";

export type LocalRunParams = ChatRunParams & {
  forwardedProps: Record<string, unknown>;
  abortController: AbortController;
};

/** Mirrors the client's abort signal (stop button, unmount) onto the model stream. */
function controllerFor({ signal }: { signal: AbortSignal | undefined }): AbortController {
  const controller = new AbortController();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener("abort", () => controller.abort(), { once: true });
  return controller;
}

export async function* localChatStream({
  input,
  signal,
  run,
}: {
  input: unknown;
  signal: AbortSignal | undefined;
  run: (params: LocalRunParams) => Promise<AsyncIterable<StreamChunk>>;
}): AsyncGenerator<StreamChunk> {
  const params = await chatParamsFromRequestBody(input);
  const stream = await run({
    messages: params.messages,
    threadId: params.threadId,
    runId: params.runId,
    parentRunId: params.parentRunId,
    resume: params.resume,
    forwardedProps: params.forwardedProps,
    abortController: controllerFor({ signal }),
  });
  yield* stream;
}
