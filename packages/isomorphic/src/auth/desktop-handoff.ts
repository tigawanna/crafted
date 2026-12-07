import { z } from "zod";

/**
 * Desktop sign-in handoff contract, shared by Nest (enforces), the web app
 * (validates before minting), and the desktop app's frontend.
 */

/** Path every desktop redirect uses, for custom schemes and loopback alike. */
export const DESKTOP_CALLBACK_PATH = "/auth/callback";

/** `cravfted-dev` is for unpackaged/dev desktop builds and is refused in production. */
export const DESKTOP_SCHEMES = {
  production: ["cravfted"],
  other: ["cravfted", "cravfted-dev"],
} as const;

/** RFC 7636: an S256 challenge is 43 base64url chars. */
export const desktopCodeChallengeSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, "invalid S256 code challenge");

/** RFC 7636: a verifier is 43–128 unreserved chars. */
export const desktopCodeVerifierSchema = z
  .string()
  .regex(/^[A-Za-z0-9._~-]{43,128}$/, "invalid code verifier");

/** The handoff code is 32 random bytes, base64url. */
export const desktopHandoffCodeSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, "invalid code");

/** Desktop-generated CSRF state, echoed back untouched; Nest never sees it. */
export const desktopStateSchema = z.string().regex(/^[A-Za-z0-9_-]{16,128}$/, "invalid state");

export const desktopRedirectUriSchema = z.string().trim().min(1).max(200);

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "[::1]"]);

/**
 * Desktop redirects a code may be sent to:
 * - a registered custom scheme, exactly `<scheme>://auth/callback`;
 * - an RFC 8252 loopback listener, `http://127.0.0.1:<port>/auth/callback`
 *   (or `[::1]`), on any port, in every environment. It is the fallback
 *   where deep links are unreliable. PKCE binds the code to the app that
 *   started the flow, so a listener on another port cannot redeem it.
 */
export function isAllowedDesktopRedirect({
  value,
  production,
}: {
  value: string;
  production: boolean;
}): boolean {
  const schemes = production ? DESKTOP_SCHEMES.production : DESKTOP_SCHEMES.other;
  const callback = DESKTOP_CALLBACK_PATH.slice(1);
  if (schemes.some((scheme) => value === `${scheme}://${callback}`)) return true;
  return isLoopbackRedirect({ value });
}

function isLoopbackRedirect({ value }: { value: string }): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "http:") return false;
  if (!LOOPBACK_HOSTS.has(url.hostname)) return false;
  if (url.port === "" || url.username !== "" || url.password !== "") return false;
  if (url.pathname !== DESKTOP_CALLBACK_PATH || url.search !== "" || url.hash !== "") return false;
  // Reject anything the URL parser had to normalise (case, dot segments, default ports).
  return url.href === value;
}

/** Where the browser sends the user after minting: the desktop callback plus code and state. */
export function desktopCallbackUrl({
  redirectUri,
  code,
  state,
}: {
  redirectUri: string;
  code: string;
  state: string;
}) {
  const query = new URLSearchParams({ code, state });
  return `${redirectUri}?${query.toString()}`;
}
