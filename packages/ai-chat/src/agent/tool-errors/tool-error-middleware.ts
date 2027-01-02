/**
 * Tells the model why a tool failed. TanStack keeps a failed tool's reason in
 * the message's `error` field and sets `content` to "null"; the OpenRouter
 * adapter (1.0.0) sends only `content`. Without this the model reads `null`,
 * so it repeats the same bad call or reports a failed write as done.
 */
import type { ChatMiddleware, ModelMessage } from "@tanstack/ai";

function withReason({ message }: { message: ModelMessage }): ModelMessage {
  if (message.role !== "tool" || !message.error) return message;
  return { ...message, content: JSON.stringify({ error: message.error }) };
}

/** Changes only what the provider is sent; the stored history stays as it was. */
export function toolErrorMiddleware(): ChatMiddleware {
  return {
    name: "tool-error-text",
    onConfig(ctx, config) {
      if (ctx.phase !== "beforeModel") return;
      const messages = config.providerMessages ?? config.messages;
      if (!messages.some((message) => message.role === "tool" && message.error)) return;
      return { providerMessages: messages.map((message) => withReason({ message })) };
    },
  };
}
