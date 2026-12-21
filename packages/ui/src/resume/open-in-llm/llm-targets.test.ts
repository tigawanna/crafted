import { describe, expect, it } from "vitest";
import { buildLlmTargetUrl, LLM_TARGETS, MAX_PREFILL_URL_LENGTH } from "./llm-targets";

function target({ id }: { id: string }) {
  const found = LLM_TARGETS.find((item) => item.id === id);
  if (!found) throw new Error(`no target ${id}`);
  return found;
}

describe("buildLlmTargetUrl", () => {
  it("puts the prompt in the link for apps that read it", () => {
    const result = buildLlmTargetUrl({
      target: target({ id: "claude" }),
      prompt: 'Tailor {"a": 1}',
    });
    expect(result.prefilled).toBe(true);
    expect(new URL(result.url).searchParams.get("q")).toBe('Tailor {"a": 1}');
    expect(result.url.startsWith("https://claude.ai/new?")).toBe(true);
  });

  it("opens the plain page for apps without a prompt parameter", () => {
    const result = buildLlmTargetUrl({ target: target({ id: "deepseek" }), prompt: "Tailor" });
    expect(result).toEqual({ url: "https://chat.deepseek.com/", prefilled: false });
  });

  it("leaves a prompt that would make the link too long to the clipboard", () => {
    const prompt = "x".repeat(MAX_PREFILL_URL_LENGTH);
    const result = buildLlmTargetUrl({ target: target({ id: "chatgpt" }), prompt });
    expect(result).toEqual({ url: "https://chatgpt.com/", prefilled: false });
  });
});
