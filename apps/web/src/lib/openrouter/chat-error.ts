import { isApiKeyErrorMessage, isAppSignedOutMessage } from "@/lib/openrouter/is-api-key-error";
import {
  AI_ERROR_CODES,
  parseAiErrorCode,
  type AiErrorCode,
} from "@repo/isomorphic/agentic/ai-errors";

export type ChatErrorKind =
  | "signed-out"
  | "premium"
  | "credits"
  | "forbidden"
  | "api-key"
  | "openrouter"
  | "daily-limit"
  | "rate-limit"
  | "timeout"
  | "other";

const DAILY_LIMIT_PATTERN = /per[- ]day|daily/i;
const RATE_LIMIT_PATTERN = /rate.?limit|\b429\b|too many requests|free-models-per/i;
const TIMEOUT_PATTERN =
  /time(d)?[ -]?out|\b(408|502|503|504)\b|ETIMEDOUT|ECONNRESET|socket hang up|fetch failed|network ?error|connection dropped|terminated|overloaded|stream (ended|closed)|pending interrupts exist/i;

const KIND_BY_CODE: Record<AiErrorCode, ChatErrorKind> = {
  [AI_ERROR_CODES.SIGN_IN_REQUIRED]: "signed-out",
  [AI_ERROR_CODES.PREMIUM_REQUIRED]: "premium",
  [AI_ERROR_CODES.INSUFFICIENT_CREDITS]: "credits",
  [AI_ERROR_CODES.ORIGIN_FORBIDDEN]: "forbidden",
  [AI_ERROR_CODES.INVALID_REQUEST]: "other",
  [AI_ERROR_CODES.OPENROUTER_API_KEY]: "api-key",
  [AI_ERROR_CODES.OPENROUTER_RATE_LIMIT]: "rate-limit",
  [AI_ERROR_CODES.OPENROUTER_ERROR]: "openrouter",
};

export function classifyChatError(message: string): ChatErrorKind {
  const code = parseAiErrorCode({ text: message });
  if (code) return KIND_BY_CODE[code];
  if (isAppSignedOutMessage(message)) return "signed-out";
  if (isApiKeyErrorMessage(message)) return "api-key";
  if (RATE_LIMIT_PATTERN.test(message)) {
    return DAILY_LIMIT_PATTERN.test(message) ? "daily-limit" : "rate-limit";
  }
  if (TIMEOUT_PATTERN.test(message)) return "timeout";
  return "other";
}

export const CHAT_ERROR_HINTS: Record<ChatErrorKind, string> = {
  "signed-out": "This browser is signed out, so the chat never reached OpenRouter.",
  premium: "Hosted AI needs waitlist premium. Join or claim it from your profile.",
  credits: "Hosted AI is out of résumé credits for this month.",
  forbidden: "The app refused this chat. That is not OpenRouter rejecting your API key.",
  "api-key": "OpenRouter rejected the saved API key. Check it in settings.",
  openrouter: "OpenRouter returned an error after the app accepted the request.",
  "daily-limit":
    "This model's daily free limit is used up. Pick another model, or add credits on OpenRouter.",
  "rate-limit":
    "The model is rate limited. It was already retried for about a minute; wait a little and retry, or pick another model.",
  timeout: "The model took too long to answer or the connection dropped.",
  other: "The last run failed.",
};

/** Shown when a dropped stream left an interrupt that blocks every later send. */
export const STALLED_INTERRUPT_MESSAGE =
  "The connection dropped mid tool call, so the chat is stuck. Retry to clear that and continue.";

export const CONTINUE_AFTER_ERROR_PROMPT =
  "The last run stopped with an error partway through. Continue from where you stopped.";

/** Whether the failed run got as far as a reply; if not, the prompt itself is resent. */
export function failedRunHasReply(messages: ReadonlyArray<{ role: string }>): boolean {
  const last = messages.at(-1);
  return last !== undefined && last.role !== "user";
}
