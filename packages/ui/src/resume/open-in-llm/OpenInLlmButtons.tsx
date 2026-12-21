/* "Open in ChatGPT / Claude / …" buttons: copy the prompt, then open the chat app. */
import type { ComponentType } from "react";
import { toast } from "sonner";
import {
  ClaudeIcon,
  DeepSeekIcon,
  GeminiIcon,
  OpenAiIcon,
} from "../../icon/ai-providers/AiProviderIcons";
import { Button } from "../../ui/button";
import { buildLlmTargetUrl, LLM_TARGETS, type LlmTarget, type LlmTargetId } from "./llm-targets";

const ICONS: Record<LlmTargetId, ComponentType<{ className?: string }>> = {
  chatgpt: OpenAiIcon,
  claude: ClaudeIcon,
  gemini: GeminiIcon,
  deepseek: DeepSeekIcon,
};

export type OpenExternal = (args: { url: string }) => void;

interface OpenInLlmButtonsProps {
  prompt: string;
  openExternal: OpenExternal;
}

export function OpenInLlmButtons({ prompt, openExternal }: OpenInLlmButtonsProps) {
  async function open({ target }: { target: LlmTarget }) {
    // Copy first: the clipboard needs this page focused, and the new tab or
    // browser window takes focus. It is also the fallback when the link
    // can't carry the prompt.
    const copied = await navigator.clipboard
      .writeText(prompt)
      .then(() => true)
      .catch((_error: unknown) => false);
    const { url, prefilled } = buildLlmTargetUrl({ target, prompt });
    openExternal({ url });
    if (prefilled) {
      toast.success(`Opened ${target.name} with your prompt`, {
        description: "Paste its JSON reply below.",
      });
      return;
    }
    if (copied) {
      toast.success(`Prompt copied. Paste it into ${target.name}.`);
      return;
    }
    toast.error("Couldn't copy the prompt", {
      description: `Use "View / edit prompt" to copy it into ${target.name}.`,
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2" data-test="open-in-llm">
      <span className="text-muted-foreground text-xs">Open in</span>
      {LLM_TARGETS.map((target) => {
        const Icon = ICONS[target.id];
        return (
          <Button
            key={target.id}
            type="button"
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={() => void open({ target })}
            data-test={`open-in-${target.id}`}
          >
            <Icon className="size-4" />
            {target.name}
          </Button>
        );
      })}
    </div>
  );
}
