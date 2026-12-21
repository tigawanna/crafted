/* Chat apps the Prompt tab can open with the tailoring prompt. */

export type LlmTargetId = "chatgpt" | "claude" | "gemini" | "deepseek";

export interface LlmTarget {
  id: LlmTargetId;
  name: string;
  /** Page that starts a new chat. */
  url: string;
  /** Query parameter the page reads to fill in the message box, if it has one. */
  promptParam?: string;
}

export const LLM_TARGETS: readonly LlmTarget[] = [
  { id: "chatgpt", name: "ChatGPT", url: "https://chatgpt.com/", promptParam: "q" },
  { id: "claude", name: "Claude", url: "https://claude.ai/new", promptParam: "q" },
  { id: "gemini", name: "Gemini", url: "https://gemini.google.com/app" },
  { id: "deepseek", name: "DeepSeek", url: "https://chat.deepseek.com/" },
];

/**
 * Long URLs get cut off by servers and proxies, so a prompt that would push
 * the link past this length is not put in it; the clipboard carries it.
 */
export const MAX_PREFILL_URL_LENGTH = 8000;

/** The link to open, and whether it already carries the prompt. */
export function buildLlmTargetUrl({ target, prompt }: { target: LlmTarget; prompt: string }) {
  if (!target.promptParam) {
    return { url: target.url, prefilled: false };
  }
  const url = new URL(target.url);
  url.searchParams.set(target.promptParam, prompt);
  const href = url.toString();
  if (href.length > MAX_PREFILL_URL_LENGTH) {
    return { url: target.url, prefilled: false };
  }
  return { url: href, prefilled: true };
}

/** What the web build does; the desktop app passes its system-browser opener instead. */
export function openInNewTab({ url }: { url: string }) {
  window.open(url, "_blank", "noopener,noreferrer");
}
