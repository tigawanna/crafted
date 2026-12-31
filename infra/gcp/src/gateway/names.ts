/** Google API Gateway lives in belgium — not available in europe-west3. */

export const GATEWAY_REGION = "europe-west1";
export const GATEWAY_API_ID = "cravfted-api";
export const GATEWAY_ID = "cravfted-gateway";
export const GATEWAY_ACCOUNT_ID = "cravfted-gateway";
/** Prefix for hashed config ids (`cravfted-v1-<sha256-8>`). Do not pin a live id. */
export const GATEWAY_CONFIG_ID = "cravfted-v1";
export const GATEWAY_BACKEND_AUDIENCE = "https://cravfted-nest";
export const SYNC_BACKEND_AUDIENCE = "https://cravfted-sync";
/** Frankfurt: same region as Nest, next to Postgres. */
export const SYNC_REGION = "europe-west3";
/** Public origin (`SERVER_URL` / `VITE_NEST_API_URL`). Independent of Nest's run.app URI. */
export const GATEWAY_URL = "https://cravfted-gateway-1039119674459.europe-west1.gateway.dev";
export const FIREBASE_PROJECT_ID = "mkulima-mdogo-92c1b";
/** The live web origin. "crafted" is the spelling Firebase Hosting was registered with. */
export const FRONTEND_URL = "https://crafted.tigawanna.vip";
export const NEST_TIMEOUT_SECONDS = 300;
export const SYNC_TIMEOUT_SECONDS = 60;
export const NEST_OPENAPI_PATH_PREFIX = "/api";
