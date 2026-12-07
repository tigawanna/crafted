/** How long a minted desktop sign-in code stays redeemable. */
export const DESKTOP_CODE_TTL_MS = 60_000;

/** Minting is authenticated: tracked per user. */
export const DESKTOP_CODE_RATE_LIMIT = { ttlMs: 60_000, limit: 10 };

/** Redeeming is public: tracked per IP. */
export const DESKTOP_TOKEN_RATE_LIMIT = { ttlMs: 60_000, limit: 20 };
