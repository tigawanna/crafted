import * as GCP from "@alchemy.run/gcp";
import { adopt } from "alchemy/AdoptPolicy";
import * as Output from "alchemy/Output";
import * as Effect from "effect/Effect";
import {
  FIREBASE_PROJECT_ID,
  FIREBASE_SERVICE_ACCOUNT_EMAIL,
  FRONTEND_URL,
  GATEWAY_ACCOUNT_ID,
  GATEWAY_URL,
  SYNC_BACKEND_AUDIENCE,
  SYNC_REGION,
} from "../gateway/names.ts";
import { syncImage } from "../images/sync-image.ts";
import { grantPostgresAccessor, nestSecrets, postgresUrlEnv } from "../nest/secrets.ts";

/**
 * Go server (`apps/go-api`): sync, sign-in handoff, waitlist, credits, admin.
 * Same shape as Nest: IAM on, only GatewayRuntime has `run.invoker`, and the
 * Gateway sends it the routes in `../gateway/openapi/policy.ts`.
 * Its own service account can read the Postgres secret, and may act as
 * FIREBASE_SERVICE_ACCOUNT_EMAIL once that is set up by hand (docs/firebase.md).
 */
export default class SyncApi extends GCP.Run.Service<SyncApi>()(
  "SyncApi",
  Effect.gen(function* () {
    const { imageRef } = yield* syncImage;

    const runtime = yield* GCP.IAM.ServiceAccount("SyncRuntime", {
      displayName: "cravfted-sync Cloud Run",
    });

    // The IAM API that signs desktop sign-in tokens; disabled by default.
    // Same logical id as in nest-api.ts, so both services share the resource.
    yield* GCP.ServiceUsage.ProjectService("IamCredentialsApi", {
      service: "iamcredentials.googleapis.com",
    });

    const gatewayRuntime = yield* GCP.IAM.ServiceAccount("GatewayRuntime", {
      accountId: GATEWAY_ACCOUNT_ID,
      displayName: "cravfted API Gateway → Nest",
    }).pipe(adopt(true));

    const { postgresUrl } = yield* nestSecrets;

    yield* grantPostgresAccessor({
      id: "SyncReadsPostgresUrl",
      postgresUrl,
      member: runtime.email,
    });

    return {
      serviceId: "cravfted-sync",
      // Named here because CI sets no region, and Alchemy then creates new
      // services in us-central1, an ocean away from Postgres.
      location: SYNC_REGION,
      invokerIamDisabled: false,
      customAudiences: [SYNC_BACKEND_AUDIENCE],
      template: {
        serviceAccount: runtime.email,
        // Gen1 starts faster than gen2 and allows less than 512Mi of memory.
        executionEnvironment: "EXECUTION_ENVIRONMENT_GEN1",
        maxInstanceRequestConcurrency: 40,
        scaling: { minInstanceCount: 0, maxInstanceCount: 2 },
        containers: [
          {
            image: imageRef,
            ports: [{ containerPort: 8080 }],
            resources: { limits: { cpu: "1", memory: "256Mi" }, cpuIdle: true },
            env: [
              { name: "FIREBASE_PROJECT_ID", value: FIREBASE_PROJECT_ID },
              { name: "FIREBASE_SERVICE_ACCOUNT_EMAIL", value: FIREBASE_SERVICE_ACCOUNT_EMAIL },
              { name: "POSTGRES_POOL_MAX", value: "2" },
              { name: "GATEWAY_BACKEND_AUDIENCE", value: SYNC_BACKEND_AUDIENCE },
              {
                name: "GATEWAY_SERVICE_ACCOUNT_EMAIL",
                value: Output.interpolate`${gatewayRuntime.email}`,
              },
              { name: "SERVER_URL", value: GATEWAY_URL },
              { name: "FRONTEND_URL", value: FRONTEND_URL },
              postgresUrlEnv({ postgresUrl }),
            ],
            // Checked every second: the server listens within milliseconds, and
            // the first request waits for this probe.
            startupProbe: {
              httpGet: { path: "/health", port: 8080 },
              periodSeconds: 1,
              failureThreshold: 30,
            },
          },
        ],
      },
    };
  }),
  Effect.succeed({}),
) {}
