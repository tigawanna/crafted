import * as GCP from "@alchemy.run/gcp";
import { adopt } from "alchemy/AdoptPolicy";
import * as Effect from "effect/Effect";
import { syncImage } from "../images/sync-image.ts";
import { grantPostgresAccessor, nestSecrets, postgresUrlEnv } from "../nest/secrets.ts";

/**
 * Weekly `sync_event` squash. Same Go image as the server, run as
 * `sync compact`. Own SA so a leaked job token is not the server.
 * Job env is Postgres + compaction bounds only — not Gateway/Firebase/PORT.
 */
export default class EventLogCompactor extends GCP.Run.Job<EventLogCompactor>()(
  "EventLogCompactor",
  Effect.gen(function* () {
    const { imageRef } = yield* syncImage;

    // Adopt if this accountId already exists (console, gcloud, other tool).
    const runtime = yield* GCP.IAM.ServiceAccount("CompactorRuntime", {
      accountId: "cravfted-compactor",
      displayName: "cravfted event-log Cloud Run Job",
    }).pipe(adopt(true));

    const { postgresUrl } = yield* nestSecrets;

    yield* grantPostgresAccessor({
      id: "CompactorReadsPostgresUrl",
      postgresUrl,
      member: runtime.email,
    });

    return {
      jobId: "cravfted-event-log-compactor",
      taskCount: 1,
      parallelism: 1,
      timeout: "300s",
      maxRetries: 0,
      executionEnvironment: "EXECUTION_ENVIRONMENT_GEN2",
      serviceAccount: runtime.email,
      containers: [
        {
          name: "event-log-compactor",
          image: imageRef,
          // Spelled out, to replace the command the Nest image used to need.
          command: ["/sync"],
          args: ["compact"],
          env: [
            { name: "COMPACTION_RETENTION_MS", value: "604800000" },
            { name: "COMPACTION_DRY_RUN", value: "true" },
            { name: "COMPACTION_MAX_USERS", value: "100" },
            { name: "COMPACTION_MAX_EVENTS_PER_USER", value: "5000" },
            { name: "COMPACTION_TIME_BUDGET_MS", value: "120000" },
            postgresUrlEnv({ postgresUrl }),
          ],
          resources: { limits: { cpu: "1", memory: "512Mi" } },
        },
      ],
    };
  }),
  Effect.succeed({}),
) {}
