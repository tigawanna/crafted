/** `get_app_status`: one read across every area this host can report on. */
import {
  APP_STATUS_AREAS,
  type AppStatusArea,
  type AppStatusReport,
  type GetAppStatusToolInput,
  type GetAppStatusToolOutput,
} from "@repo/isomorphic/agentic/tool-schemas/settings/index";
import { appearanceReport } from "./insights/appearance.ts";
import { assistantReport } from "./insights/assistant.ts";
import { embeddingsReport } from "./insights/embeddings.ts";
import { performanceReport } from "./insights/performance.ts";
import { syncReport } from "./insights/sync.ts";
import type { AppSettingsProvider } from "./provider.ts";

const DEFAULT_DAYS = 7;

type Reader = () => Promise<AppStatusReport>;

function readers({
  provider,
  days,
  now,
}: {
  provider: AppSettingsProvider;
  days: number;
  now: number;
}): Partial<Record<AppStatusArea, Reader>> {
  const { sync, embeddings, performance, assistant, appearance } = provider;
  return {
    sync: sync && (async () => syncReport({ raw: await sync(), now })),
    embeddings: embeddings && (async () => embeddingsReport({ raw: await embeddings(), now })),
    performance: performance && (async () => performanceReport({ raw: await performance(), now })),
    assistant: assistant && (async () => assistantReport({ raw: await assistant({ days }), days })),
    appearance: appearance && (async () => appearanceReport({ host: appearance })),
  };
}

export async function getAppStatus({
  provider,
  input,
  now = Date.now(),
}: {
  provider: AppSettingsProvider | undefined;
  input: GetAppStatusToolInput;
  now?: number;
}): Promise<GetAppStatusToolOutput> {
  const asked = input.areas?.length ? input.areas : APP_STATUS_AREAS;
  const available = provider ? readers({ provider, days: input.days ?? DEFAULT_DAYS, now }) : {};
  const wanted = APP_STATUS_AREAS.filter((area) => asked.includes(area));
  const reports = await Promise.all(
    wanted.flatMap((area) => {
      const read = available[area];
      if (!read) return [];
      // One area failing (a Go call erroring) still reports the others.
      return [
        read().catch((error: unknown): AppStatusReport => ({
          area,
          summary: [],
          issues: [
            `Could not read ${area}: ${error instanceof Error ? error.message : String(error)}`,
          ],
          facts: {},
        })),
      ];
    }),
  );
  return {
    reports,
    issues: reports.flatMap((report) => report.issues),
    unavailable: wanted.filter((area) => !available[area]),
  };
}
