import type { LocalToolContext } from "@repo/ai-chat/tools/tool-context";
import { eventSourcedResumeAiClientTools } from "@repo/ai-chat/tools/client-tools";
import { instrumentClientTools } from "@repo/ai-chat/tools/inspector/instrument";
import { resumeInspectorSource } from "@repo/ai-chat/tools/inspector/sources";
import type { RefObject } from "react";
import type { PromptAreaHandle } from "../../../prompt-area/types";
import { useRegisterInspectorSource } from "./use-register-inspector-source";

// Dev builds time every résumé tool call for the inspector, once per module load.
if (import.meta.env.DEV) instrumentClientTools({ tools: eventSourcedResumeAiClientTools });

/** Points the dev tool inspector at the résumé chat while it is open. */
export function useResumeInspectorSource({
  context,
  composerRef,
}: {
  context: LocalToolContext;
  composerRef: RefObject<PromptAreaHandle | null>;
}) {
  useRegisterInspectorSource({
    id: "resume",
    enabled: true,
    revision: "resume",
    get: () =>
      resumeInspectorSource({
        context,
        onAsk: ({ name }) => {
          composerRef.current?.setText(`Call the \`${name}\` tool to `);
          window.setTimeout(() => composerRef.current?.focus(), 0);
        },
      }),
  });
}
