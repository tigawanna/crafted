import type { AiRouting } from "@repo/isomorphic/agentic/routing";
import type { chatParamsFromRequestBody } from "@tanstack/ai";

/** The AG-UI request fields a chat run continues from (as the client sent them). */
export type ChatRunParams = Pick<
  Awaited<ReturnType<typeof chatParamsFromRequestBody>>,
  "messages" | "threadId" | "runId" | "parentRunId" | "resume"
>;

/** The user's own model connection; the key is theirs, never a server key. */
export type AgentModelSettings = {
  userId: string;
  apiKey?: string;
  model?: string;
  routing?: AiRouting;
};

/**
 * Where run logs go. Nest passes its `Logger`; the browser passes `console`.
 * Both already have these two methods.
 */
export type ChatLogger = {
  log: (message: string) => void;
  warn: (message: string) => void;
};

/** What every caller of a runner provides besides the agent's own inputs. */
export type ChatRunHost = {
  /** Sent as OpenRouter's HTTP-Referer: the app's origin. */
  frontendOrigin: string;
  /** Aborting it stops the model stream (client disconnect, page close). */
  abortController?: AbortController;
};
