import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { SYNC_SERVER_PATHS } from "./policy.ts";
import { API_SPEC_PATH } from "./spec.ts";
import { transformOpenApi } from "./transform.ts";

/** The real description, so a path that is missing from it fails here. */
const spec = parse(
  transformOpenApi({
    source: readFileSync(API_SPEC_PATH, "utf8"),
    config: {
      serverUrl: "https://gateway.test",
      firebaseProjectId: "project",
      nest: { address: "https://nest.test", audience: "nest", timeoutSeconds: 300 },
      sync: { address: "https://sync.test", audience: "sync", timeoutSeconds: 60 },
    },
  }),
);

type Operation = { security: unknown[]; "x-google-backend"?: string };
const operations = Object.entries<Record<string, Operation>>(spec.paths).flatMap(([route, item]) =>
  Object.entries(item).map(([method, operation]) => ({ name: `${method} ${route}`, operation })),
);

describe("Gateway spec", () => {
  it("sends every operation on the sync paths, preflight included, to the Go server", () => {
    for (const route of SYNC_SERVER_PATHS) {
      expect(spec.paths[route]?.options, route).toBeDefined();
      for (const operation of Object.values(spec.paths[route])) {
        expect(operation).toMatchObject({ "x-google-backend": "sync-api" });
      }
    }
  });

  it("leaves everything else on Nest, the default backend", () => {
    expect(spec["x-google-backend"]).toBe("nest-api");
    for (const [route, item] of Object.entries<Record<string, Operation>>(spec.paths)) {
      if (SYNC_SERVER_PATHS.has(route)) continue;
      for (const [method, operation] of Object.entries(item)) {
        if (method === "options") continue;
        expect(operation["x-google-backend"], `${method} ${route}`).toBeUndefined();
      }
    }
  });

  it("lets only these operations through without a Firebase token", () => {
    const open = operations.filter(
      ({ name, operation }) => !name.startsWith("options ") && operation.security.length === 0,
    );
    expect(open.map(({ name }) => name).sort()).toEqual([
      "get /api/public-resumes/{id}",
      "get /health",
      "get /ready",
      "post /api/auth/desktop/token",
      "post /api/waitlist",
    ]);
  });

  it("serves both desktop sign-in paths", () => {
    expect(spec.paths["/api/auth/desktop/code"].post.security).toEqual([{ firebase: [] }]);
    expect(spec.paths["/api/auth/desktop/token"].post).toBeDefined();
  });

  it("gives each service its own address and audience", () => {
    const { backends } = spec["x-google-api-management"];
    expect(backends["nest-api"]).toMatchObject({
      address: "https://nest.test",
      jwtAudience: "nest",
    });
    expect(backends["sync-api"]).toMatchObject({
      address: "https://sync.test",
      jwtAudience: "sync",
    });
  });
});
