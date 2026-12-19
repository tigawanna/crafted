/* Backs the assistant's Settings tools (get_app_status, set_appearance,
   edit_custom_theme, run_maintenance) with the desktop's Go services and
   appearance store. Insights are computed in @repo/ai-chat; this only reads. */
import {
  setAppSettingsProvider,
  type AppSettingsProvider,
} from "@repo/ai-chat/tools/app-settings/provider";
import { goStoreClient } from "@/data-access-layer/app-db/go/store-client";
import { embeddingsClient } from "@/modules/embeddings/embeddings-client";
import { telemetryClient } from "@/modules/telemetry/telemetry-client";
import { appearanceHost } from "./appearance-host";
import { runMaintenance } from "./maintenance";

const RECENT_SAMPLES = 5;
const SPIKES = 50;

const provider: AppSettingsProvider = {
  sync: () => goStoreClient.status(),
  async embeddings() {
    const [ready, settings, models, index, counts] = await Promise.all([
      embeddingsClient.ready(),
      embeddingsClient.settings(),
      embeddingsClient.models(),
      embeddingsClient.indexStatus(),
      embeddingsClient.counts(),
    ]);
    return { ready, coolDown: settings.coolDown, models, index, counts };
  },
  async performance() {
    const [settings, recent, history, spikes] = await Promise.all([
      telemetryClient.settings(),
      telemetryClient.recent(),
      telemetryClient.history({ hours: 24 }),
      telemetryClient.spikes({ limit: SPIKES }),
    ]);
    return { monitoring: settings.monitor, recent: recent.slice(-RECENT_SAMPLES), history, spikes };
  },
  assistant: ({ days }) => telemetryClient.agentHealth({ days }),
  appearance: appearanceHost,
  maintenance: runMaintenance,
};

/** Installs the provider; returns the function that removes it. */
export function installAppSettingsProvider() {
  setAppSettingsProvider({ provider });
  return () => setAppSettingsProvider({ provider: undefined });
}
