import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  FIREBASE_PROJECT_ID,
  GATEWAY_BACKEND_AUDIENCE,
  NEST_OPENAPI_PATH_PREFIX,
  NEST_TIMEOUT_SECONDS,
  SYNC_BACKEND_AUDIENCE,
  SYNC_TIMEOUT_SECONDS,
} from "../names.ts";
import { transformOpenApi } from "./transform.ts";

const packageRoot = fileURLToPath(new URL("../../../", import.meta.url));

/** Nest Swagger JSON if exported (`alchemy:gateway-spec`); otherwise the tiny example spec. */
export function nestOpenApiSource() {
  const generated = `${packageRoot}nest.openapi.json`;
  const example = `${packageRoot}gateway.openapi.example.yaml`;
  const path = existsSync(generated) ? generated : example;
  return { path, source: readFileSync(path, "utf8") };
}

export function gatewayOpenApiYaml({
  nestAddress,
  syncAddress,
  serverUrl,
}: {
  nestAddress: string;
  syncAddress: string;
  serverUrl: string;
}) {
  const { source } = nestOpenApiSource();
  return transformOpenApi({
    source,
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
      nestOpenApiPathPrefix: NEST_OPENAPI_PATH_PREFIX,
    },
  });
}
