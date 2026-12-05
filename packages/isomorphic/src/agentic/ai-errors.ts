export const AI_ERROR_CODES = {
  SIGN_IN_REQUIRED: "AI_SIGN_IN_REQUIRED",
  PREMIUM_REQUIRED: "PREMIUM_REQUIRED",
  INSUFFICIENT_CREDITS: "INSUFFICIENT_CREDITS",
  ORIGIN_FORBIDDEN: "AI_ORIGIN_FORBIDDEN",
  INVALID_REQUEST: "AI_INVALID_REQUEST",
  OPENROUTER_API_KEY: "OPENROUTER_API_KEY",
  OPENROUTER_RATE_LIMIT: "OPENROUTER_RATE_LIMIT",
  OPENROUTER_ERROR: "OPENROUTER_ERROR",
} as const;

export type AiErrorCode = (typeof AI_ERROR_CODES)[keyof typeof AI_ERROR_CODES];

const CODES = new Set<string>(Object.values(AI_ERROR_CODES));

export function isAiErrorCode(value: string): value is AiErrorCode {
  return CODES.has(value);
}

/** Stable prefix so chat clients can classify even when they only keep `Error.message`. */
export function formatAiErrorText({ code, message }: { code: AiErrorCode; message: string }) {
  return `[${code}] ${message}`;
}

export function parseAiErrorCode({ text }: { text: string }): AiErrorCode | undefined {
  const tagged = /\[([A-Z][A-Z0-9_]*)\]/.exec(text);
  if (tagged && isAiErrorCode(tagged[1])) return tagged[1];
  const quoted = /"code"\s*:\s*"([A-Z][A-Z0-9_]*)"/.exec(text);
  if (quoted && isAiErrorCode(quoted[1])) return quoted[1];
  for (const code of Object.values(AI_ERROR_CODES)) {
    if (text.includes(code)) return code;
  }
  return undefined;
}

export function classifyAiFailure({ message }: { message: string }): {
  code: AiErrorCode;
  status: number;
} {
  const existing = parseAiErrorCode({ text: message });
  if (existing) return { code: existing, status: statusForAiError({ code: existing }) };

  if (/sign in to use ai|unauthorized/i.test(message)) {
    return { code: AI_ERROR_CODES.SIGN_IN_REQUIRED, status: 401 };
  }
  if (/premium access required|join the waitlist/i.test(message)) {
    return { code: AI_ERROR_CODES.PREMIUM_REQUIRED, status: 403 };
  }
  if (/insufficient_credits|résumé credits|credits reset/i.test(message)) {
    return { code: AI_ERROR_CODES.INSUFFICIENT_CREDITS, status: 402 };
  }
  if (/^\s*forbidden\s*$/i.test(message)) {
    return { code: AI_ERROR_CODES.ORIGIN_FORBIDDEN, status: 403 };
  }
  if (
    /apikey and model are required|invalid[^.\n]*(api[ -]?)?key|incorrect api key|no auth credentials|user not found/i.test(
      message,
    )
  ) {
    return { code: AI_ERROR_CODES.OPENROUTER_API_KEY, status: 401 };
  }
  if (/rate.?limit|\b429\b|too many requests|free-models-per/i.test(message)) {
    return { code: AI_ERROR_CODES.OPENROUTER_RATE_LIMIT, status: 429 };
  }
  if (/openrouter/i.test(message)) {
    return { code: AI_ERROR_CODES.OPENROUTER_ERROR, status: 502 };
  }
  return { code: AI_ERROR_CODES.INVALID_REQUEST, status: 400 };
}

export function statusForAiError({ code }: { code: AiErrorCode }): number {
  if (code === AI_ERROR_CODES.SIGN_IN_REQUIRED) return 401;
  if (code === AI_ERROR_CODES.PREMIUM_REQUIRED) return 403;
  if (code === AI_ERROR_CODES.INSUFFICIENT_CREDITS) return 402;
  if (code === AI_ERROR_CODES.ORIGIN_FORBIDDEN) return 403;
  if (code === AI_ERROR_CODES.OPENROUTER_API_KEY) return 401;
  if (code === AI_ERROR_CODES.OPENROUTER_RATE_LIMIT) return 429;
  if (code === AI_ERROR_CODES.OPENROUTER_ERROR) return 502;
  return 400;
}
