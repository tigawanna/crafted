import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  FIREBASE_PROJECT_ID,
  GATEWAY_BACKEND_AUDIENCE,
  NEST_TIMEOUT_SECONDS,
  SYNC_BACKEND_AUDIENCE,
  SYNC_TIMEOUT_SECONDS,
} from "../names.ts";
import { transformOpenApi } from "./transform.ts";

/** The API description, kept next to the server that answers it. */
export const API_SPEC_PATH = fileURLToPath(
  new URL("../../../../../apps/go-api/api/openapi.yaml", import.meta.url),
);

export function gatewayOpenApiYaml({
  nestAddress,
  syncAddress,
  serverUrl,
}: {
  nestAddress: string;
  syncAddress: string;
  serverUrl: string;
}) {
  return transformOpenApi({
    source: readFileSync(API_SPEC_PATH, "utf8"),
    config: {
      serverUrl,
      firebaseProjectId: FIREBASE_PROJECT_ID,
      nest: {
        address: nestAddress,
        audience: GATEWAY_BACKEND_AUDIENCE,
        timeoutSeconds: NEST_TIMEOUT_SECONDS,
      },
      sync: {
        address: syncAddress,
        audience: SYNC_BACKEND_AUDIENCE,
        timeoutSeconds: SYNC_TIMEOUT_SECONDS,
      },
    },
  });
}
