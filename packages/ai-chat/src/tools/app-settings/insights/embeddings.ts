import type { AppStatusReport } from "@repo/isomorphic/agentic/tool-schemas/settings/index";
import type { EmbeddingsRaw } from "../provider.ts";
import { formatAgo, formatBytes, plural } from "./format.ts";

/** Below this share of rows indexed (and no pass running), search misses things. */
const COVERAGE_FLOOR = 0.95;

export function embeddingsReport({
  raw,
  now,
}: {
  raw: EmbeddingsRaw;
  now: number;
}): AppStatusReport {
  const active = raw.models.find((model) => model.active && model.downloaded);
  const embedded = raw.counts.reduce((sum, count) => sum + count.embedded, 0);
  const rows = raw.counts.reduce((sum, count) => sum + count.rows, 0);
  const coverage = rows === 0 ? 1 : embedded / rows;
  const summary: string[] = [];
  const issues: string[] = [];

  if (active) summary.push(`Search model: ${active.name}.`);
  else {
    const smallest = [...raw.models].sort((a, b) => a.approxBytes - b.approxBytes)[0];
    issues.push(
      smallest
        ? `No embedding model is set up, so search matches words only. The smallest is ${smallest.name} (about ${formatBytes({ bytes: smallest.approxBytes })}).`
        : "No embedding model is set up, so search matches words only.",
    );
  }
  summary.push(`${embedded} of ${rows} rows indexed (${Math.round(coverage * 100)}%).`);
  if (raw.index.running) {
    summary.push(`Indexing now: ${raw.index.done} of ${raw.index.total}.`);
  } else if (active && coverage < COVERAGE_FLOOR) {
    issues.push(
      `${plural({ count: rows - embedded, one: "row is", many: "rows are" })} not indexed; rebuilding the index fixes it.`,
    );
  }
  if (raw.index.pausedUntil && raw.index.pausedUntil > now) {
    summary.push(
      `Indexing is paused until ${new Date(raw.index.pausedUntil).toLocaleTimeString()}.`,
    );
  }
  if (raw.index.error) issues.push(`Last index pass failed: ${raw.index.error}`);
  if (raw.index.lastFullRun > 0) {
    summary.push(`Last full pass ${formatAgo({ at: raw.index.lastFullRun, now })}.`);
  }
  summary.push(raw.coolDown ? "Cool-down is on (gentler on the CPU)." : "Cool-down is off.");

  return {
    area: "embeddings",
    summary,
    issues,
    facts: {
      ready: raw.ready,
      model: active?.name ?? null,
      embedded,
      rows,
      indexing: raw.index.running,
      coolDown: raw.coolDown,
    },
    options: raw.models.map((model) => ({
      id: model.id,
      label: model.name,
      detail: [
        model.active ? "active" : null,
        model.downloaded
          ? "downloaded"
          : `about ${formatBytes({ bytes: model.approxBytes })} to download`,
      ]
        .filter(Boolean)
        .join(", "),
    })),
  };
}
