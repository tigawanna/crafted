/** How long a minted desktop sign-in code stays redeemable. */
export const DESKTOP_CODE_TTL_MS = 60_000;

/** Minting is authenticated: tracked per user. */
export const DESKTOP_CODE_RATE_LIMIT = { ttlMs: 60_000, limit: 10 };

/** Redeeming is public: tracked per IP. */
export const DESKTOP_TOKEN_RATE_LIMIT = { ttlMs: 60_000, limit: 20 };

/** Path every desktop redirect must use, for custom schemes and loopback alike. */
export const DESKTOP_CALLBACK_PATH = "/auth/callback";

/** `cravfted-dev` is for unpackaged/dev desktop builds and is refused in production. */
export const DESKTOP_SCHEMES = {
  production: ["cravfted"],
  other: ["cravfted", "cravfted-dev"],
} as const;
