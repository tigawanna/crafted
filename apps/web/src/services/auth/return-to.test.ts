import { describe, expect, it } from "vite-plus/test";
import { hrefFromRouterLocation, returnToNavigate, sanitizeReturnTo } from "./return-to";

describe("sanitizeReturnTo", () => {
  it("keeps same-origin relative paths, queries, and hashes", () => {
    expect(sanitizeReturnTo({ value: "/dashboard?tab=resumes#latest" })).toBe(
      "/dashboard?tab=resumes#latest",
    );
  });

  it.each([
    undefined,
    "",
    "https://evil.example/phishing",
    "//evil.example/phishing",
    "/\\evil.example",
    "javascript:alert(1)",
  ])("rejects unsafe return destination %s", (value) => {
    expect(sanitizeReturnTo({ value })).toBe("/");
  });
});

describe("returnToNavigate", () => {
  it("splits the fragment so post-login navigation can restore the section", () => {
    expect(returnToNavigate({ value: "/profile#waitlist" })).toEqual({
      to: "/profile",
      search: {},
      hash: "waitlist",
    });
  });

  it("keeps the query so flows like desktop sign-in resume with their parameters", () => {
    expect(
      returnToNavigate({
        value:
          "/auth/desktop?codeChallenge=abc&state=s1&redirectUri=cravfted%3A%2F%2Fauth%2Fcallback",
      }),
    ).toEqual({
      to: "/auth/desktop",
      search: { codeChallenge: "abc", state: "s1", redirectUri: "cravfted://auth/callback" },
      hash: undefined,
    });
  });

  it("drops the query of an unsafe returnTo along with the rest of it", () => {
    expect(returnToNavigate({ value: "https://evil.example/?x=1" })).toEqual({
      to: "/",
      search: {},
      hash: undefined,
    });
  });
});

describe("hrefFromRouterLocation", () => {
  it("rebuilds a relative href including the hash", () => {
    expect(hrefFromRouterLocation({ pathname: "/profile", searchStr: "", hash: "waitlist" })).toBe(
      "/profile#waitlist",
    );
  });
});
