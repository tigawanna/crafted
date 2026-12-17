import type { AppStatusReport } from "@repo/isomorphic/agentic/tool-schemas/settings/index";
import type { PerformanceRaw } from "../provider.ts";
import { formatBytes, median, plural, round1 } from "./format.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const BUSY_CPU = 25;
const HEAVY_RSS = 1.5 * 1024 ** 3;
const MANY_SPIKES = 3;

/** The activity named in the most spikes, e.g. "embeddings index" or "agent dashboard". */
function commonestActivity({ spikes }: { spikes: PerformanceRaw["spikes"] }) {
  const counts = new Map<string, number>();
  for (const spike of spikes) {
    for (const activity of spike.activities ?? []) {
      counts.set(activity, (counts.get(activity) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).at(0);
}

export function performanceReport({
  raw,
  now,
}: {
  raw: PerformanceRaw;
  now: number;
}): AppStatusReport {
  const typicalCpu = round1(median({ values: raw.history.map((minute) => minute.cpuMedian) }));
  const busyCpu = round1(Math.max(0, ...raw.history.map((minute) => minute.cpuP95)));
  const memory = raw.recent.at(-1)?.rssBytes ?? raw.history.at(-1)?.rssMedian ?? 0;
  const lastDay = raw.spikes.filter((spike) => now - spike.at < DAY_MS);
  const crashes = lastDay.filter((spike) => spike.kind === "exit");
  const spikes = lastDay.filter((spike) => spike.kind !== "exit");
  const summary: string[] = [];
  const issues: string[] = [];

  if (!raw.monitoring) summary.push("Performance monitoring is off (Settings → Performance).");
  if (raw.history.length > 0) {
    summary.push(`CPU over the last day: typically ${typicalCpu}%, busy moments ${busyCpu}%.`);
  }
  if (memory > 0) summary.push(`Memory now: ${formatBytes({ bytes: memory })}.`);
  summary.push(
    `${plural({ count: spikes.length, one: "spike", many: "spikes" })} in the last 24 hours.`,
  );

  if (typicalCpu > BUSY_CPU) {
    issues.push(`The app typically uses ${typicalCpu}% CPU, which is high when idle.`);
  }
  if (memory > HEAVY_RSS) issues.push(`Memory use is high: ${formatBytes({ bytes: memory })}.`);
  if (spikes.length >= MANY_SPIKES) {
    const common = commonestActivity({ spikes });
    issues.push(
      common
        ? `${spikes.length} spikes today, most during “${common[0]}” (${common[1]}).`
        : `${spikes.length} spikes today with nothing named running.`,
    );
  }
  if (crashes.length > 0) {
    issues.push(
      `The app closed without shutting down ${plural({ count: crashes.length, one: "time", many: "times" })} today.`,
    );
  }

  return {
    area: "performance",
    summary,
    issues,
    facts: {
      monitoring: raw.monitoring,
      typicalCpuPercent: typicalCpu,
      busyCpuPercent: busyCpu,
      memoryBytes: memory,
      spikes24h: spikes.length,
      uncleanExits24h: crashes.length,
    },
  };
}
