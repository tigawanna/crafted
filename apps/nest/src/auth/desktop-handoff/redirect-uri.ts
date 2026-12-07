import { DESKTOP_CALLBACK_PATH, DESKTOP_SCHEMES } from "./desktop-handoff.constants.js";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "[::1]"]);

/**
 * Desktop redirects the handoff may send a code to:
 * - a registered custom scheme, exactly `<scheme>://auth/callback`;
 * - an RFC 8252 loopback listener, `http://127.0.0.1:<port>/auth/callback`
 *   (or `[::1]`), on any port, in every environment. It is the fallback
 *   where deep links are unreliable. PKCE binds the code to the app that
 *   started the flow, so a listener on another port cannot redeem it.
 */
export function isAllowedDesktopRedirect({
  value,
  nodeEnv,
}: {
  value: string;
  nodeEnv: "development" | "test" | "production";
}): boolean {
  const schemes = nodeEnv === "production" ? DESKTOP_SCHEMES.production : DESKTOP_SCHEMES.other;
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
