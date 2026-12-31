import { parse, stringify } from "yaml";
import {
  HTTP_METHODS,
  PUBLIC_OPERATIONS,
  REQUIRED_PUBLIC_OPERATIONS,
  SYNC_SERVER_PATHS,
} from "./policy.ts";
import {
  ensurePathParameters,
  opaqueJsonRequestBodies,
  stripOpenApi31ForGateway,
} from "./sanitize.ts";

/** One Cloud Run service behind the Gateway. */
export type GatewayBackend = { address: string; audience: string; timeoutSeconds: number };

/** Nest OpenAPI → Gateway spec: Firebase security, `/api` prefix, Nest and sync backends. */
export type GatewayOpenApiConfig = {
  serverUrl: string;
  firebaseProjectId: string;
  nest: GatewayBackend;
  sync: GatewayBackend;
  nestOpenApiPathPrefix?: string;
};

export function transformOpenApi({
  source,
  config,
}: {
  source: string;
  config: GatewayOpenApiConfig;
}) {
  const parsed: unknown = parse(source);
  const document = requireRecord({ value: parsed, label: "OpenAPI document" });
  const paths = normalizePaths({ document, config });
  document.paths = paths;
  document.servers = [{ url: config.serverUrl, "x-google-endpoint": { allowCors: true } }];
  document.security = [{ firebase: [] }];
  document.components = withFirebaseSecurity({
    document,
    firebaseProjectId: config.firebaseProjectId,
  });
  document["x-google-backend"] = "nest-api";
  document["x-google-api-management"] = {
    backends: {
      "nest-api": backendEntry(config.nest),
      "sync-api": backendEntry(config.sync),
    },
  };

  for (const { route, method } of REQUIRED_PUBLIC_OPERATIONS) {
    const pathItem = requireRecord({ value: paths[route] ?? {}, label: route });
    if (pathItem[method] === undefined)
      pathItem[method] = { responses: { "200": { description: "OK" } } };
    paths[route] = pathItem;
  }

  for (const [route, value] of Object.entries(paths)) {
    const pathItem = requireRecord({ value, label: route });
    const backend = SYNC_SERVER_PATHS.has(route) ? "sync-api" : "nest-api";
    for (const method of HTTP_METHODS) {
      const operation = pathItem[method];
      if (method === "options") continue;
      if (operation === undefined) continue;
      const operationRecord = requireRecord({ value: operation, label: `${route} ${method}` });
      if (
        typeof operationRecord.operationId !== "string" ||
        operationRecord.operationId.length === 0
      ) {
        operationRecord.operationId = `${method}${route.replace(/[^A-Za-z0-9]+/g, "_")}`;
      }
      operationRecord.security = PUBLIC_OPERATIONS.has(`${method} ${route}`)
        ? []
        : [{ firebase: [] }];
      // Nest is the document's default backend, so only the others are named.
      if (backend !== "nest-api") operationRecord["x-google-backend"] = backend;
    }
    pathItem.options = corsOperation({ route, backend });
    paths[route] = pathItem;
  }

  ensurePathParameters({ paths });
  opaqueJsonRequestBodies({ paths });
  document.openapi = "3.0.3";
  return stringify(stripOpenApi31ForGateway({ value: document }));
}

function backendEntry({ address, audience, timeoutSeconds }: GatewayBackend) {
  return {
    address,
    jwtAudience: audience,
    pathTranslation: "APPEND_PATH_TO_ADDRESS",
    protocol: "http/1.1",
    deadline: timeoutSeconds,
  };
}

function normalizePaths({
  document,
  config,
}: {
  document: Record<string, unknown>;
  config: GatewayOpenApiConfig;
}) {
  const source = requireRecord({ value: document.paths, label: "OpenAPI paths" });
  const prefix = config.nestOpenApiPathPrefix?.replace(/\/$/, "");
  const apiRoot = prefix || "/api";
  const paths: Record<string, unknown> = {};

  for (const [sourceRoute, value] of Object.entries(source)) {
    const prefixed =
      prefix && !sourceRoute.startsWith(`${prefix}/`) ? `${prefix}${sourceRoute}` : sourceRoute;
    const route = prefixed.length > 1 && prefixed.endsWith("/") ? prefixed.slice(0, -1) : prefixed;
    if (paths[route] !== undefined && route !== prefixed) continue;
    if (route === `${apiRoot}/test-users` || route.startsWith(`${apiRoot}/test-users/`)) continue;
    if (route === `${apiRoot}/auth` || route.startsWith(`${apiRoot}/auth/`)) continue;
    paths[route] = value;
  }
  return paths;
}

function withFirebaseSecurity({
  document,
  firebaseProjectId,
}: {
  document: Record<string, unknown>;
  firebaseProjectId: string;
}) {
  const components = requireRecord({
    value: document.components ?? {},
    label: "OpenAPI components",
  });
  components.securitySchemes = {
    api_key: { type: "apiKey", name: "key", in: "query" },
    firebase: {
      type: "oauth2",
      flows: { implicit: { authorizationUrl: "", scopes: {} } },
      "x-google-auth": {
        issuer: `https://securetoken.google.com/${firebaseProjectId}`,
        jwksUri:
          "https://www.googleapis.com/service_accounts/v1/metadata/x509/securetoken@system.gserviceaccount.com",
        audiences: [firebaseProjectId],
      },
    },
  };
  return components;
}

function corsOperation({ route, backend }: { route: string; backend: string }) {
  const headers = {
    "Access-Control-Allow-Origin": { schema: { type: "string" } },
    "Access-Control-Allow-Methods": { schema: { type: "string" } },
    "Access-Control-Allow-Headers": { schema: { type: "string" } },
    "Access-Control-Allow-Credentials": { schema: { type: "string" } },
    "Access-Control-Max-Age": { schema: { type: "string" } },
  };
  return {
    operationId: `cors${route.replace(/[^A-Za-z0-9]+/g, "_")}`,
    security: [],
    "x-google-backend": backend,
    responses: { "204": { description: "CORS preflight", headers } },
  };
}

function requireRecord({
  value,
  label,
}: {
  value: unknown;
  label: string;
}): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`Expected ${label} to be an object`);
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
