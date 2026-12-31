export const HTTP_METHODS = ["get", "post", "put", "patch", "delete", "head", "options"] as const;

/** Where the API description's paths live. */
export const API_PREFIX = "/api";

/**
 * Paths the Go sync server answers (every method on them, preflight included).
 * Everything else goes to Nest, which still has these routes: remove a path
 * here and deploy to send it back.
 */
export const SYNC_SERVER_PATHS: ReadonlySet<string> = new Set([
  "/health",
  "/ready",
  "/api/auth/desktop/code",
  "/api/auth/desktop/token",
  "/api/waitlist",
  "/api/waitlist/claim",
  "/api/credits",
  "/api/credits/checks",
  "/api/credits/ledger",
  "/api/public-resumes",
  "/api/public-resumes/mine",
  "/api/public-resumes/unpublish",
  "/api/public-resumes/{id}",
  "/api/public-resumes/{id}/unpublish",
  "/api/sync/access",
  "/api/sync/events",
  "/api/admin/stats",
  "/api/admin/users",
  "/api/admin/waitlist",
  "/api/admin/waitlist/stats",
  "/api/admin/waitlist/export",
  "/api/admin/waitlist/entries/{id}",
  "/api/admin/credits/{userId}",
  "/api/admin/credits/{userId}/ledger",
  "/api/admin/credits/{userId}/grants",
  "/api/admin/events",
  "/api/admin/events/collections",
  "/api/admin/events/users",
  "/api/admin/event-log/squash",
  "/api/admin/tables",
  "/api/admin/tables/{table}",
  "/api/admin/tables/{table}/rows/{rowKey}",
  "/api/admin/tables/{table}/truncate",
]);

/** Probes: public, outside `/api`, so not in the API description. */
export const PROBE_PATHS = ["/health", "/ready"] as const;
