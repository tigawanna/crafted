/** Method+path pairs that skip Firebase at the Gateway. Nest still authorizes. */
export const HTTP_METHODS = ["get", "post", "put", "patch", "delete", "head", "options"] as const;

export const PUBLIC_OPERATIONS = new Set([
  "get /health",
  "get /ready",
  "get /api/docs",
  "get /api/docs-json",
  "post /api/waitlist",
  "get /api/public-resumes/{id}",
  // Desktop redeems its PKCE code before it has a Firebase token.
  "post /api/auth/desktop/token",
]);

/**
 * Paths the Go sync server answers (every method on them, preflight included).
 * Everything else goes to Nest, which still has these routes: remove a path
 * here and deploy to send it back.
 */
export const SYNC_SERVER_PATHS = new Set([
  "/api/sync/access",
  "/api/sync/events",
  "/api/admin/stats",
]);

export const REQUIRED_PUBLIC_OPERATIONS = [
  { route: "/health", method: "get" },
  { route: "/ready", method: "get" },
  { route: "/api/docs", method: "get" },
  { route: "/api/docs-json", method: "get" },
] as const;
