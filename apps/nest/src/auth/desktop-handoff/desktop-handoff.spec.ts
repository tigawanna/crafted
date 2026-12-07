import { hashHandoffCode, newHandoffCode, s256Challenge, verifyPkce } from "./pkce.js";
import { isAllowedDesktopRedirect } from "./redirect-uri.js";

const verifier = "M25iVXpKU3puUjFaYWg3T1NDTDQtcW1ROUY5YXlwalNoc0hhakxifmZHag";

describe("pkce", () => {
  it("matches an independent Web Crypto S256 implementation", async () => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    const expected = Buffer.from(digest).toString("base64url");
    expect(s256Challenge({ verifier })).toBe(expected);
    expect(expected).toHaveLength(43);
  });

  it("accepts the matching verifier and rejects others", () => {
    const challenge = s256Challenge({ verifier });
    expect(verifyPkce({ verifier, challenge })).toBe(true);
    expect(verifyPkce({ verifier: `${verifier}x`, challenge })).toBe(false);
    expect(verifyPkce({ verifier, challenge: challenge.slice(1) })).toBe(false);
  });

  it("mints 43-char URL-safe codes and hashes them deterministically", () => {
    const code = newHandoffCode();
    expect(code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newHandoffCode()).not.toBe(code);
    expect(hashHandoffCode({ code })).toBe(hashHandoffCode({ code }));
    expect(hashHandoffCode({ code })).not.toContain(code);
  });
});

describe("isAllowedDesktopRedirect", () => {
  const allowed = (value: string, nodeEnv: "production" | "development" = "production") =>
    isAllowedDesktopRedirect({ value, nodeEnv });

  it("accepts the production scheme everywhere and the dev scheme outside production", () => {
    expect(allowed("cravfted://auth/callback")).toBe(true);
    expect(allowed("cravfted-dev://auth/callback")).toBe(false);
    expect(allowed("cravfted-dev://auth/callback", "development")).toBe(true);
  });

  it("accepts loopback on any port in every environment", () => {
    expect(allowed("http://127.0.0.1:49152/auth/callback")).toBe(true);
    expect(allowed("http://[::1]:8080/auth/callback")).toBe(true);
    expect(allowed("http://127.0.0.1:49152/auth/callback", "development")).toBe(true);
  });

  it.each([
    "cravfted://auth/callback/extra",
    "cravfted://auth/callback?x=1",
    "CRAVFTED://auth/callback",
    "evil://auth/callback",
    "https://127.0.0.1:443/auth/callback",
    "http://localhost:5000/auth/callback",
    "http://127.0.0.1/auth/callback",
    "http://127.0.0.1:5000/other",
    "http://127.0.0.1:5000/auth/callback?next=https://evil.example",
    "http://127.0.0.1:5000/auth/callback#frag",
    "http://user@127.0.0.1:5000/auth/callback",
    "http://127.0.0.1:5000/auth/../auth/callback",
    "http://127.0.0.1.evil.example:5000/auth/callback",
    "https://cravfted.example/auth/callback",
    "not a url",
  ])("rejects %s", (value) => {
    expect(allowed(value, "development")).toBe(false);
  });
});
