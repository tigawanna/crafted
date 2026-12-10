import { describe, expect, it } from "vitest";
import {
  AI_ERROR_CODES,
  classifyAiFailure,
  formatAiErrorText,
  parseAiErrorCode,
} from "./ai-errors";

describe("AI error codes", () => {
  it("tags and parses Nest premium vs OpenRouter key failures", () => {
    expect(
      parseAiErrorCode({
        text: formatAiErrorText({
          code: AI_ERROR_CODES.PREMIUM_REQUIRED,
          message: "Premium access required",
        }),
      }),
    ).toBe(AI_ERROR_CODES.PREMIUM_REQUIRED);
    expect(classifyAiFailure({ message: "apiKey and model are required" }).code).toBe(
      AI_ERROR_CODES.OPENROUTER_API_KEY,
    );
    expect(classifyAiFailure({ message: "You've used your résumé credits this month." }).code).toBe(
      AI_ERROR_CODES.INSUFFICIENT_CREDITS,
    );
  });

  it("does not treat a generic Forbidden as an OpenRouter key error", () => {
    expect(classifyAiFailure({ message: "Forbidden" })).toEqual({
      code: AI_ERROR_CODES.ORIGIN_FORBIDDEN,
      status: 403,
    });
  });
});
