import { describe, expect, it } from "vitest";
import { desktopCallbackUrl, isAllowedDesktopRedirect } from "./desktop-handoff.js";

describe("isAllowedDesktopRedirect", () => {
  const allowed = (value: string, production = true) =>
    isAllowedDesktopRedirect({ value, production });

  it("accepts the production scheme everywhere and the dev scheme outside production", () => {
    expect(allowed("cravfted://auth/callback")).toBe(true);
    expect(allowed("cravfted-dev://auth/callback")).toBe(false);
    expect(allowed("cravfted-dev://auth/callback", false)).toBe(true);
  });

  it("accepts loopback on any port in every environment", () => {
    expect(allowed("http://127.0.0.1:49152/auth/callback")).toBe(true);
    expect(allowed("http://[::1]:8080/auth/callback")).toBe(true);
    expect(allowed("http://127.0.0.1:49152/auth/callback", false)).toBe(true);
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
    expect(allowed(value, false)).toBe(false);
  });
});

describe("desktopCallbackUrl", () => {
  it("appends code and state as an encoded query", () => {
    expect(
      desktopCallbackUrl({ redirectUri: "cravfted://auth/callback", code: "a-b_c", state: "s1" }),
    ).toBe("cravfted://auth/callback?code=a-b_c&state=s1");
  });
});
