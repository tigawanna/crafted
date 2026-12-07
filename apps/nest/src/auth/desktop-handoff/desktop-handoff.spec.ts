import { hashHandoffCode, newHandoffCode, s256Challenge, verifyPkce } from "./pkce.js";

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
