/**
 * In-browser connections for the two assistants. Drop-in replacements for
 * `fetchServerSentEvents(<Nest route>)` in `useChat({ connection })`: same
 * `forwardedProps`, same parsing as `apps/nest/src/ai/ai.controller.ts`, but
 * the model is called from the page with the user's own key. Nest's access
 * checks (sign-in, premium, credits) and rate limits do not apply here.
 *
 * The runners load with a dynamic `import()` so the OpenRouter SDK is only
 * downloaded when a chat actually starts.
 */
import {
  dashboardAssistantForwardedPropsSchema,
  eventSourcedResumeTailorForwardedPropsSchema,
} from "@repo/isomorphic/agentic/request-schemas";
import { stream } from "@tanstack/ai-client";
import type { ChatLogger } from "../agent/types.ts";
import { localChatStream } from "./local-stream.ts";

export type LocalConnectionOptions = {
  /** Sent to OpenRouter as `user` and in run logs; "local" when signed out. */
  getUserId: () => string;
  logger?: ChatLogger;
};

function pageOrigin(): string {
  return globalThis.location?.origin ?? "";
}

export function localResumeConnection({ getUserId, logger = console }: LocalConnectionOptions) {
  return stream((_messages, _data, signal, input) =>
    localChatStream({
      input,
      signal,
      run: async (params) => {
        const data = eventSourcedResumeTailorForwardedPropsSchema.parse(params.forwardedProps);
        const { runResumeChat } = await import("../resume/run-resume-chat.ts");
        return runResumeChat({
          resumeId: data.resumeId,
          activeResumeId: data.activeResumeId,
          activeJob: data.activeJobId
            ? { id: data.activeJobId, label: data.activeJobLabel ?? "" }
            : undefined,
          systemPrompt: data.systemPrompt,
          skillInstructions: data.skillInstructions,
          slopGuard: data.slopGuard,
          messages: params.messages,
          threadId: params.threadId,
          runId: params.runId,
          parentRunId: params.parentRunId,
          resume: params.resume,
          apiKey: data.apiKey,
          model: data.model,
          routing: data.routing,
          userId: getUserId() || "local",
          frontendOrigin: pageOrigin(),
          abortController: params.abortController,
          logger,
        });
      },
    }),
  );
}

export function localDashboardConnection({ getUserId, logger = console }: LocalConnectionOptions) {
  return stream((_messages, _data, signal, input) =>
    localChatStream({
      input,
      signal,
      run: async (params) => {
        const data = dashboardAssistantForwardedPropsSchema.parse(params.forwardedProps);
        const { runDashboardChat } = await import("../dashboard/run-dashboard-chat.ts");
        return runDashboardChat({
          today: data.today,
          slopGuard: data.slopGuard,
          skillInstructions: data.skillInstructions,
          messages: params.messages,
          threadId: params.threadId,
          runId: params.runId,
          parentRunId: params.parentRunId,
          resume: params.resume,
          apiKey: data.apiKey,
          model: data.model,
          routing: data.routing,
          userId: getUserId() || "local",
          page: data.page,
          frontendOrigin: pageOrigin(),
          abortController: params.abortController,
          logger,
        });
      },
    }),
  );
}
