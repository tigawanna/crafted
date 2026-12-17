/**
 * Reads a TOOL_CALL_RESULT chunk: did the tool fail, and with what message.
 * TanStack marks a thrown tool (client or server) with
 * `metadata.tanstack.state === "output-error"`; a tool that returns
 * `{ error: "…" }` on purpose (a handled failure the model should see)
 * counts as failed too, since that is still a call that did not do its job.
 */
function record(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  return Object.fromEntries(Object.entries(value));
}

function stateOf({ chunk }: { chunk: unknown }): unknown {
  return record(record(record(chunk)?.metadata)?.tanstack)?.state;
}

function parsedError({ content }: { content: string }): string | undefined {
  try {
    const error = record(JSON.parse(content))?.error;
    return typeof error === "string" ? error : undefined;
  } catch {
    return undefined;
  }
}

export function toolOutcome({ chunk, content }: { chunk: unknown; content: string }) {
  const error = parsedError({ content });
  if (stateOf({ chunk }) === "output-error") return { ok: false, error: error ?? content };
  if (error !== undefined) return { ok: false, error };
  return { ok: true, error: "" };
}

export function errorMessage({ error }: { error: unknown }): string {
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : "Unknown error";
}
