/**
 * Where the Settings tools get their data. The desktop registers a provider
 * backed by its Go services (sync, embeddings, telemetry) and its appearance
 * store; a host without one simply does not get those tools. The shapes are
 * structural subsets of the Go bindings, so this package never imports them.
 */
import type {
  AppearanceSnapshot,
  CustomThemeRecord,
  RunMaintenanceToolInput,
  RunMaintenanceToolOutput,
  SetAppearanceToolInput,
} from "@repo/isomorphic/agentic/tool-schemas/settings/index";

export type SyncRaw = {
  isSyncing: boolean;
  isSynced: boolean;
  pendingCount: number;
  failedCount: number;
  deadLetterCount: number;
  /** The sync server's id; null when sync is off. */
  backendId: string | null;
  lastSyncAt: number | null;
  lastError: string | null;
};

export type EmbeddingsRaw = {
  ready: boolean;
  coolDown: boolean;
  models: ReadonlyArray<{
    id: string;
    name: string;
    approxBytes: number;
    downloaded: boolean;
    active: boolean;
  }>;
  index: {
    running: boolean;
    done: number;
    total: number;
    error?: string;
    lastFullRun: number;
    pausedUntil?: number;
  };
  counts: ReadonlyArray<{ label: string; embedded: number; rows: number }>;
};

export type PerformanceRaw = {
  monitoring: boolean;
  /** The last few live samples, newest last. */
  recent: ReadonlyArray<{ cpuPercent: number; rssBytes: number }>;
  /** Per-minute stats for the last 24 hours. */
  history: ReadonlyArray<{ cpuMedian: number; cpuP95: number; rssMedian: number }>;
  spikes: ReadonlyArray<{
    at: number;
    kind: string;
    peakCpu: number;
    peakRss: number;
    baselineCpu: number;
    activities: ReadonlyArray<string> | null;
  }>;
};

export type AssistantRaw = {
  runs: number;
  errors: number;
  aborted: number;
  avgDurationMs: number;
  tools: ReadonlyArray<{
    tool: string;
    calls: number;
    errors: number;
    avgMs: number;
    maxMs: number;
    lastError: string;
  }>;
};

export type ThemeColorsInput = Omit<CustomThemeRecord, "id">;

export type AppearanceHost = {
  get: () => AppearanceSnapshot;
  set: (input: SetAppearanceToolInput) => void;
  themes: () => ReadonlyArray<CustomThemeRecord>;
  create: (input: ThemeColorsInput) => CustomThemeRecord | null;
  update: (input: { id: string; theme: ThemeColorsInput }) => CustomThemeRecord | null;
  /** Returns the removed theme, or null when there was none. */
  remove: (input: { id: string }) => CustomThemeRecord | null;
};

export type AppSettingsProvider = {
  sync?: () => Promise<SyncRaw>;
  embeddings?: () => Promise<EmbeddingsRaw>;
  performance?: () => Promise<PerformanceRaw>;
  assistant?: (input: { days: number }) => Promise<AssistantRaw>;
  appearance?: AppearanceHost;
  maintenance?: (input: RunMaintenanceToolInput) => Promise<RunMaintenanceToolOutput>;
};

let current: AppSettingsProvider | undefined;

export function setAppSettingsProvider({
  provider,
}: {
  provider: AppSettingsProvider | undefined;
}) {
  current = provider;
}

export function getAppSettingsProvider(): AppSettingsProvider | undefined {
  return current;
}

/** Settings tools this host can run; the others are not sent to the model. */
export function settingsToolAvailable({ name }: { name: string }): boolean {
  const provider = current;
  switch (name) {
    case "get_app_status":
      return provider !== undefined && Object.values(provider).some(Boolean);
    case "set_appearance":
    case "edit_custom_theme":
      return provider?.appearance !== undefined;
    case "run_maintenance":
      return provider?.maintenance !== undefined;
    default:
      return true;
  }
}
