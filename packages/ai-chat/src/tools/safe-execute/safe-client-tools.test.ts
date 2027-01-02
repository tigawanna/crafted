/*
 * A failing tool must not end the chat. Runs the real ChatClient against a
 * stubbed OpenRouter: the model asks for tools, they fail in different ways,
 * and the run has to go back to the model with the error and finish.
 */
import { getPlaybookToolDefinition } from "@repo/isomorphic/agentic/definitions/assistant-definitions";
import { semanticSearchToolDefinition } from "@repo/isomorphic/agentic/definitions/semantic-search-definitions";
import { canonicalInterruptJson } from "@tanstack/ai";
import { ChatClient } from "@tanstack/ai-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { localResumeConnection } from "../../client/local-connections.ts";
import { safeClientTools } from "./safe-client-tools.ts";

type Playbook = { name: "edit_resume"; when: string; steps: string[] };
type Run = () => Playbook | Promise<Playbook>;
type SentMessage = { role: string; content: unknown };

const playbook: Playbook = { name: "edit_resume", when: "editing", steps: ["read"] };
const fail: Run = () => {
  throw new Error("Unknown field header");
};
const succeed: Run = () => playbook;
const succeedLater: Run = () => new Promise((resolve) => setTimeout(() => resolve(playbook), 50));

function sse({ deltas, finish }: { deltas: object[]; finish: string }) {
  const chunks = [...deltas, {}].map((delta, index) => ({
    id: "gen-1",
    object: "chat.completion.chunk",
    created: 1,
    model: "openai/gpt-4o-mini",
    choices: [{ index: 0, delta, finish_reason: index === deltas.length ? finish : null }],
  }));
  const body = chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("");
  return new Response(`${body}data: [DONE]\n\n`, {
    headers: { "content-type": "text/event-stream" },
  });
}

function toolCall({ index }: { index: number }) {
  return {
    role: "assistant",
    tool_calls: [
      {
        index,
        id: `call_${index}`,
        type: "function",
        function: { name: "get_playbook", arguments: '{"name":"edit_resume"}' },
      },
    ],
  };
}

async function chatWith({ runs }: { runs: Run[] }) {
  const sent: SentMessage[][] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request | string, init?: RequestInit) => {
      const fromInit = typeof init?.body === "string" ? init.body : "";
      const text = request instanceof Request ? await request.text() : fromInit;
      const { messages }: { messages: SentMessage[] } = JSON.parse(text);
      sent.push(messages);
      return messages.some((message) => message.role === "tool")
        ? sse({ deltas: [{ role: "assistant", content: "Recovered." }], finish: "stop" })
        : sse({ deltas: runs.map((_run, index) => toolCall({ index })), finish: "tool_calls" });
    }),
  );
  const queue = [...runs];
  const client = new ChatClient({
    threadId: "t1",
    connection: localResumeConnection({
      getUserId: () => "user-1",
      logger: { log: () => {}, warn: () => {} },
    }),
    tools: safeClientTools({
      tools: [getPlaybookToolDefinition.client(() => (queue.shift() ?? succeed)())],
    }),
    forwardedProps: { resumeId: "resume-1", apiKey: "sk-or-test", model: "openai/gpt-4o-mini" },
  });
  await client.sendMessage("go");
  await vi.waitFor(() => expect(sent).toHaveLength(2), { timeout: 5_000 });
  await vi.waitFor(() => expect(client.getIsLoading()).toBe(false), { timeout: 5_000 });
  return { client, results: sent[1]?.filter((message) => message.role === "tool") ?? [] };
}

afterEach(() => vi.unstubAllGlobals());

describe("safeClientTools", () => {
  const cases: { name: string; runs: Run[]; failures: number }[] = [
    { name: "one tool throws", runs: [fail], failures: 1 },
    { name: "every tool throws", runs: [fail, fail], failures: 2 },
    { name: "the first of two throws", runs: [fail, succeed], failures: 1 },
    { name: "the last of two throws", runs: [succeed, fail], failures: 1 },
    { name: "one throws while another still runs", runs: [fail, succeedLater], failures: 1 },
  ];
  it.each(cases)("continues the chat when $name", { timeout: 30_000 }, async (testCase) => {
    const { client, results } = await chatWith({ runs: testCase.runs });

    expect(results).toHaveLength(testCase.runs.length);
    const failed = results.filter((row) => JSON.stringify(row).includes("Unknown field header"));
    expect(failed).toHaveLength(testCase.failures);
    expect(client.getMessages().at(-1)?.parts).toContainEqual(
      expect.objectContaining({ type: "text", content: "Recovered." }),
    );
  });

  it("drops undefined fields, which the interrupt serializer rejects", async () => {
    const output = {
      mode: "hybrid" as const,
      hits: [
        {
          collection: "resume",
          id: "r1",
          title: "CV",
          detail: undefined,
          matchedBy: "meaning" as const,
        },
      ],
    };
    expect(() => canonicalInterruptJson(output)).toThrow(/JSON-compatible/);

    const [tool] = safeClientTools({ tools: [semanticSearchToolDefinition.client(() => output)] });
    const result: unknown = await tool?.execute?.({ query: "react native" });

    expect(() => canonicalInterruptJson(result)).not.toThrow();
    expect(result).toEqual(output);
  });
});
