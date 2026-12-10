import { AI_ERROR_CODES, parseAiErrorCode } from "@repo/isomorphic/agentic/ai-errors";

/**
 * Chat routes can return 401 before calling OpenRouter when the browser has no session.
 * The client only keeps `HTTP error! status: 401`, which must not be read as a bad key.
 */
const APP_SIGNED_OUT_PATTERN =
  /HTTP error[! ]+status:?\s*401|^\s*Unauthorized\s*$|Sign in to use AI|AI_SIGN_IN_REQUIRED/i;

const API_KEY_ERROR_PATTERN =
  /invalid[^.\n]*(api[ -]?)?key|incorrect api key|no auth credentials|user not found|\bapi key\b/i;

export function isAppSignedOutMessage(message: string | null): boolean {
  if (!message) return false;
  const code = parseAiErrorCode({ text: message });
  if (code === AI_ERROR_CODES.SIGN_IN_REQUIRED) return true;
  if (code) return false;
  return APP_SIGNED_OUT_PATTERN.test(message);
}

export function isApiKeyErrorMessage(message: string | null): boolean {
  if (!message || isAppSignedOutMessage(message)) return false;
  const code = parseAiErrorCode({ text: message });
  if (code === AI_ERROR_CODES.OPENROUTER_API_KEY) return true;
  if (code) return false;
  return API_KEY_ERROR_PATTERN.test(message);
}
