/**
 * Shrinks a conversation for a trace: the first and last tenth of the
 * messages are kept (at least two at each end) and the middle is dropped,
 * and each kept message is cut to a few hundred characters. That keeps the
 * setup and the part that led to the failure, which is what a trace is read
 * for, without storing whole chats.
 */
import type { ModelMessage } from "@tanstack/ai";
import type { TraceMessage } from "./types.ts";

export const MAX_FIELD_CHARS = 2_000;
const MAX_MESSAGE_CHARS = 600;
const EDGE_SHARE = 0.1;
const MIN_EDGE = 2;

export function clipText({ text, max = MAX_FIELD_CHARS }: { text: string; max?: number }) {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

function contentText({ message }: { message: ModelMessage }): string {
  const { content } = message;
  if (typeof content === "string") return content;
  if (!content) return "";
  return content.map((part) => (part.type === "text" ? part.content : `[${part.type}]`)).join("\n");
}

function messageText({ message }: { message: ModelMessage }): string {
  const calls = (message.toolCalls ?? []).map((call) => `→ ${call.function.name}`);
  const error = message.error ? `error: ${message.error}` : "";
  return [contentText({ message }), ...calls, error].filter(Boolean).join("\n");
}

export function trimMessages({ messages }: { messages: ReadonlyArray<ModelMessage> }): {
  messages: TraceMessage[];
  dropped: number;
} {
  const edge = Math.max(MIN_EDGE, Math.ceil(messages.length * EDGE_SHARE));
  const keep =
    messages.length <= edge * 2
      ? [...messages]
      : [...messages.slice(0, edge), ...messages.slice(messages.length - edge)];
  return {
    messages: keep.map((message) => {
      const text = messageText({ message });
      return {
        role: message.role,
        text: clipText({ text, max: MAX_MESSAGE_CHARS }),
        chars: text.length,
      };
    }),
    dropped: messages.length - keep.length,
  };
}
