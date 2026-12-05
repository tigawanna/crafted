import { AI_ERROR_CODES } from "@repo/isomorphic/agentic/ai-errors";
import { describe, expect, it, vi } from "vite-plus/test";
import { aiFailureText, nestAiSseOptions } from "./ai-sse";

vi.mock("@/services/auth", () => ({
  authService: { getIdToken: vi.fn(async () => "firebase-token") },
}));

describe("nestAiSseOptions", () => {
  it("attaches a Firebase bearer for Gateway SSE", async () => {
    const options = await nestAiSseOptions();
    expect(options.credentials).toBe("include");
    expect(options.headers).toMatchObject({ Authorization: "Bearer firebase-token" });
    expect(options.fetch).toBeTypeOf("function");
  });
});

describe("aiFailureText", () => {
  it("keeps Nest premium distinct from OpenRouter key failures", () => {
    expect(
      aiFailureText({
        status: 403,
        body: JSON.stringify({
          error: "Premium access required. Join the waitlist from your profile.",
          code: AI_ERROR_CODES.PREMIUM_REQUIRED,
        }),
      }),
    ).toBe("[PREMIUM_REQUIRED] Premium access required. Join the waitlist from your profile.");
    expect(
      aiFailureText({
        status: 401,
        body: JSON.stringify({
          error: "Invalid API key",
          code: AI_ERROR_CODES.OPENROUTER_API_KEY,
        }),
      }),
    ).toBe("[OPENROUTER_API_KEY] Invalid API key");
  });
});
