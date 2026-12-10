import { AI_ERROR_CODES, formatAiErrorText } from "@repo/isomorphic/agentic/ai-errors";
import { describe, expect, it } from "vite-plus/test";
import { classifyChatError } from "./chat-error";
import { isApiKeyErrorMessage } from "./is-api-key-error";

describe("classifyChatError", () => {
  it("maps Nest premium and credits codes, not OpenRouter", () => {
    expect(
      classifyChatError(
        formatAiErrorText({
          code: AI_ERROR_CODES.PREMIUM_REQUIRED,
          message: "Premium access required. Join the waitlist from your profile.",
        }),
      ),
    ).toBe("premium");
    expect(
      classifyChatError(
        formatAiErrorText({
          code: AI_ERROR_CODES.INSUFFICIENT_CREDITS,
          message: "You've used your résumé credits this month.",
        }),
      ),
    ).toBe("credits");
    expect(isApiKeyErrorMessage("[PREMIUM_REQUIRED] Premium access required")).toBe(false);
  });

  it("maps OpenRouter key failures only when tagged as such", () => {
    expect(
      classifyChatError(
        formatAiErrorText({
          code: AI_ERROR_CODES.OPENROUTER_API_KEY,
          message: "Invalid API key",
        }),
      ),
    ).toBe("api-key");
    expect(classifyChatError("HTTP error status: 403")).toBe("other");
  });
});
