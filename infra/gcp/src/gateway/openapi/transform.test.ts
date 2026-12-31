import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { SYNC_SERVER_PATHS } from "./policy.ts";
import { transformOpenApi } from "./transform.ts";

const ok = { responses: { "200": { description: "OK" } } };
const source = JSON.stringify({
  openapi: "3.1.0",
  info: { title: "Nest", version: "1" },
  paths: {
    "/sync/access": { get: ok },
    "/sync/events": { get: ok, post: ok },
    "/sync/compact": { post: ok },
    "/admin/stats": { get: ok },
    "/admin/users": { get: ok },
  },
});

const spec = parse(
  transformOpenApi({
    source,
    config: {
      serverUrl: "https://gateway.test",
      firebaseProjectId: "project",
      nest: { address: "https://nest.test", audience: "nest", timeoutSeconds: 300 },
      sync: { address: "https://sync.test", audience: "sync", timeoutSeconds: 60 },
      nestOpenApiPathPrefix: "/api",
    },
  }),
);

describe("Gateway backends", () => {
  it("sends every operation on the sync paths, preflight included, to the Go server", () => {
    for (const route of SYNC_SERVER_PATHS) {
      for (const operation of Object.values(spec.paths[route])) {
        expect(operation).toMatchObject({ "x-google-backend": "sync-api" });
      }
      expect(spec.paths[route].options).toBeDefined();
      expect(spec.paths[route].get.security).toEqual([{ firebase: [] }]);
    }
  });

  it("leaves everything else on Nest, the default backend", () => {
    expect(spec["x-google-backend"]).toBe("nest-api");
    expect(spec.paths["/api/sync/compact"].post["x-google-backend"]).toBeUndefined();
    expect(spec.paths["/api/admin/users"].get["x-google-backend"]).toBeUndefined();
    expect(spec.paths["/health"].get["x-google-backend"]).toBeUndefined();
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
