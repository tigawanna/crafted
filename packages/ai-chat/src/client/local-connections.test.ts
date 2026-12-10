/*
 * The in-page résumé connection end to end, with OpenRouter replaced by a
 * stubbed `fetch`: ChatClient → forwardedProps parsing → runResumeChat →
 * client tool runs → result goes back to the model → final text.
 */
import { getPlaybookToolDefinition } from "@repo/isomorphic/agentic/definitions/assistant-definitions";
import { ChatClient } from "@tanstack/ai-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { localResumeConnection } from "./local-connections.ts";

const base = {
  id: "gen-1",
  object: "chat.completion.chunk",
  created: 1,
  model: "openai/gpt-4o-mini",
};

function sse(chunks: object[]): Response {
  const body =
    chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") + "data: [DONE]\n\n";
  return new Response(body, { headers: { "content-type": "text/event-stream" } });
}

function toolTurn(): Response {
  return sse([
    {
      ...base,
      choices: [
        { index: 0, delta: { role: "assistant", content: "Checking." }, finish_reason: null },
      ],
    },
    {
      ...base,
      choices: [
        {
          index: 0,
          delta: {
            tool_calls: [
              {
                index: 0,
                id: "call_1",
                type: "function",
                function: { name: "get_playbook", arguments: '{"name":"edit_resume"}' },
              },
            ],
          },
          finish_reason: null,
        },
      ],
    },
    { ...base, choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] },
  ]);
}

function answerTurn(): Response {
  return sse([
    {
      ...base,
      choices: [
        {
          index: 0,
          delta: { role: "assistant", content: "Read, then edit." },
          finish_reason: null,
        },
      ],
    },
    { ...base, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
  ]);
}

type SentBody = {
  messages: { role: string }[];
  tools?: { function: { name: string } }[];
  user?: string;
};

afterEach(() => vi.unstubAllGlobals());

describe("localResumeConnection", () => {
  it(
    "runs the résumé agent in-process, including a client tool round trip",
    { timeout: 30_000 },
    async () => {
      const sent: SentBody[] = [];
      vi.stubGlobal(
        "fetch",
        vi.fn(async (request: Request | string, init?: RequestInit) => {
          const fromInit = typeof init?.body === "string" ? init.body : "";
          const text = request instanceof Request ? await request.text() : fromInit;
          const body: SentBody = JSON.parse(text);
          sent.push(body);
          return body.messages.some((message) => message.role === "tool")
            ? answerTurn()
            : toolTurn();
        }),
      );
      const ran: unknown[] = [];
      const client = new ChatClient({
        threadId: "t1",
        connection: localResumeConnection({
          getUserId: () => "user-1",
          logger: { log: () => {}, warn: () => {} },
        }),
        tools: [
          getPlaybookToolDefinition.client(async (input) => {
            ran.push(input);
            return { name: "edit_resume" as const, when: "editing", steps: ["read", "edit"] };
          }),
        ],
        forwardedProps: { resumeId: "resume-1", apiKey: "sk-or-test", model: "openai/gpt-4o-mini" },
      });

      await client.sendMessage("Improve my résumé");
      await vi.waitFor(() => expect(sent).toHaveLength(2), { timeout: 10_000 });
      await vi.waitFor(() => expect(client.getIsLoading()).toBe(false), { timeout: 10_000 });

      expect(ran).toEqual([{ name: "edit_resume" }]);
      expect(sent[0]?.messages.map((message) => message.role)).toEqual(["system", "user"]);
      expect(sent[0]?.tools?.map((tool) => tool.function.name)).toContain("get_playbook");
      expect(sent[0]?.user).toBe("user-1");
      expect(sent[1]?.messages.map((message) => message.role)).toEqual([
        "system",
        "user",
        "assistant",
        "tool",
      ]);
      const last = client.getMessages().at(-1);
      expect(last?.parts).toContainEqual(
        expect.objectContaining({ type: "text", content: "Read, then edit." }),
      );
    },
  );
});
