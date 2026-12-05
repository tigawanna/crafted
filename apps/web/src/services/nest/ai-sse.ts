import { authService } from "@/services/auth";
import { formatAiErrorText, isAiErrorCode } from "@repo/isomorphic/agentic/ai-errors";
import type { FetchConnectionOptions } from "@tanstack/ai-client";

/** SSE fetch options for Nest AI. Gateway requires a Firebase bearer; cookies are not enough. */
export async function nestAiSseOptions(): Promise<FetchConnectionOptions> {
  const headers: Record<string, string> = {};
  const token = await authService.getIdToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return { credentials: "include", headers, fetch: nestAiFetch };
}

/** Lift Nest `{ error, code }` into Error.message so the chat UI can classify it. */
export async function nestAiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const response = await fetch(input, init);
  if (response.ok) return response;
  const text = await response.text();
  throw new Error(aiFailureText({ status: response.status, body: text }));
}

export function aiFailureText({ status, body }: { status: number; body: string }): string {
  let message = body.trim() || `HTTP ${status}`;
  let code: string | undefined;
  try {
    const json = JSON.parse(body) as { error?: unknown; code?: unknown };
    if (typeof json.error === "string" && json.error.trim()) message = json.error;
    if (typeof json.code === "string") code = json.code;
  } catch {
    /* not JSON */
  }
  if (code && isAiErrorCode(code)) return formatAiErrorText({ code, message });
  return message;
}
