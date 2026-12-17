import { describe, expect, it } from "vitest";
import type { AssistantRaw, EmbeddingsRaw, PerformanceRaw, SyncRaw } from "../provider.ts";
import { assistantReport } from "./assistant.ts";
import { contrastRatio, themeContrast } from "./contrast.ts";
import { embeddingsReport } from "./embeddings.ts";
import { performanceReport } from "./performance.ts";
import { syncReport } from "./sync.ts";

const NOW = Date.UTC(2026, 11, 18, 12);
const HOUR = 60 * 60 * 1000;

const syncedRaw: SyncRaw = {
  isSyncing: false,
  isSynced: true,
  pendingCount: 0,
  failedCount: 0,
  deadLetterCount: 0,
  backendId: "server-1",
  lastSyncAt: NOW - 5 * 60_000,
  lastError: null,
};

describe("sync insights", () => {
  it("says sync is off without raising an issue", () => {
    const report = syncReport({ raw: { ...syncedRaw, backendId: null }, now: NOW });
    expect(report.summary[0]).toContain("Sync is off");
    expect(report.issues).toEqual([]);
  });

  it("reports a healthy sync and flags refused and failed changes", () => {
    expect(syncReport({ raw: syncedRaw, now: NOW }).summary[0]).toBe(
      "Everything is synced (last sync 5 min ago).",
    );
    const report = syncReport({
      raw: { ...syncedRaw, isSynced: false, deadLetterCount: 2, failedCount: 1, lastError: "401" },
      now: NOW,
    });
    expect(report.issues).toEqual([
      "The server refused 2 changes; review them on the Sync events page.",
      "1 change failed to send and will retry.",
      "Last sync error: 401",
    ]);
  });
});

const embeddingsRaw: EmbeddingsRaw = {
  ready: false,
  coolDown: true,
  models: [
    { id: "big", name: "Big", approxBytes: 600 * 1024 ** 2, downloaded: false, active: false },
    { id: "small", name: "Small", approxBytes: 180 * 1024 ** 2, downloaded: false, active: true },
  ],
  index: { running: false, done: 0, total: 0, lastFullRun: 0 },
  counts: [{ label: "Jobs", embedded: 0, rows: 40 }],
};

describe("embeddings insights", () => {
  it("names the smallest model when none is set up, and lists model ids", () => {
    const report = embeddingsReport({ raw: embeddingsRaw, now: NOW });
    expect(report.issues[0]).toContain("The smallest is Small (about 180 MB)");
    expect(report.options?.map((option) => option.id)).toEqual(["big", "small"]);
  });

  it("flags rows left out of the index once a model is ready", () => {
    const models = embeddingsRaw.models.map((model) => ({ ...model, downloaded: true }));
    const report = embeddingsReport({
      raw: {
        ...embeddingsRaw,
        ready: true,
        models,
        counts: [{ label: "Jobs", embedded: 30, rows: 40 }],
      },
      now: NOW,
    });
    expect(report.summary[0]).toBe("Search model: Small.");
    expect(report.issues).toEqual(["10 rows are not indexed; rebuilding the index fixes it."]);
  });
});

describe("performance insights", () => {
  it("names the activity behind repeated spikes and counts unclean exits", () => {
    const spike = (activity: string, hoursAgo: number) => ({
      at: NOW - hoursAgo * HOUR,
      kind: "cpu",
      peakCpu: 90,
      peakRss: 0,
      baselineCpu: 5,
      activities: [activity],
    });
    const raw: PerformanceRaw = {
      monitoring: true,
      recent: [{ cpuPercent: 4, rssBytes: 500 * 1024 ** 2 }],
      history: [
        { cpuMedian: 3, cpuP95: 20, rssMedian: 0 },
        { cpuMedian: 5, cpuP95: 40, rssMedian: 0 },
      ],
      spikes: [
        spike("embeddings index", 1),
        spike("embeddings index", 2),
        spike("agent dashboard", 3),
        spike("old", 30),
        { ...spike("", 4), kind: "exit", activities: null },
      ],
    };
    const report = performanceReport({ raw, now: NOW });
    expect(report.summary).toContain("CPU over the last day: typically 4%, busy moments 40%.");
    expect(report.issues).toEqual([
      "3 spikes today, most during “embeddings index” (2).",
      "The app closed without shutting down 1 time today.",
    ]);
  });
});

describe("assistant insights", () => {
  it("flags tools that fail often or run slowly", () => {
    const raw: AssistantRaw = {
      runs: 12,
      errors: 2,
      aborted: 1,
      avgDurationMs: 4200,
      tools: [
        {
          tool: "query_collection",
          calls: 10,
          errors: 4,
          avgMs: 40,
          maxMs: 90,
          lastError: "bad field",
        },
        { tool: "semantic_search", calls: 5, errors: 0, avgMs: 3500, maxMs: 6000, lastError: "" },
        { tool: "save_job", calls: 2, errors: 2, avgMs: 10, maxMs: 10, lastError: "x" },
      ],
    };
    const report = assistantReport({ raw, days: 7 });
    expect(report.issues).toEqual([
      "query_collection failed 4 of 10 calls. Last: bad field",
      "semantic_search is slow: 3.5 s on average.",
    ]);
    expect(report.facts.toolErrors).toBe(6);
  });
});

describe("theme contrast", () => {
  it("measures WCAG contrast and warns below the thresholds", () => {
    expect(contrastRatio({ a: "#000000", b: "#ffffff" })).toBe(21);
    const result = themeContrast({ background: "#2f6f4f", text: "#3a7a5a", primary: "#ffffff" });
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("Text on the background");
  });
});
