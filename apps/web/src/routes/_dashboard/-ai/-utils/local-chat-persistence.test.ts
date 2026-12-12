// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  assistantThreadId,
  conversationStateKey,
  type AssistantStore,
} from "@repo/ai-chat/tools/assistant-conversations";
import { createLocalChatPersistence } from "./local-chat-persistence";

function memoryStore(
  seed: Record<string, string> = {},
): AssistantStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe("local chat persistence", () => {
  it("reloads only the thread id it is asked for", () => {
    const store = memoryStore();
    const persistence = createLocalChatPersistence(() => "unused", {
      keyForThread: (threadId) => conversationStateKey("u1", threadId.replace("assistant:", "")),
    });
    const original = globalThis.localStorage;
    globalThis.localStorage = store as unknown as Storage;
    void persistence.setItem(assistantThreadId("one"), {
      messages: [{ id: "m1", role: "user", parts: [{ type: "text", content: "one" }] }],
    });
    persistence.flush();
    void persistence.setItem(assistantThreadId("two"), {
      messages: [{ id: "m2", role: "user", parts: [{ type: "text", content: "two" }] }],
    });
    persistence.flush();
    const first = persistence.getItem(assistantThreadId("one"));
    const second = persistence.getItem(assistantThreadId("two"));
    if (first instanceof Promise || second instanceof Promise) {
      throw new Error("expected synchronous persistence");
    }
    expect(first?.messages).toHaveLength(1);
    expect(JSON.stringify(first)).toContain("one");
    expect(JSON.stringify(second)).toContain("two");
    expect(JSON.stringify(first)).not.toContain("two");
    globalThis.localStorage = original;
  });
});
