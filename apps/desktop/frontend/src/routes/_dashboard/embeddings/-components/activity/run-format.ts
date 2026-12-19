/* Wording for the indexer's history rows. */

const labels: Record<string, string> = {
  edits: "Indexed your edits",
  manual: "Re-indexed the library",
  schedule: "Scheduled re-index",
  startup: "Caught up after launch",
};

export function runLabel({ reason }: { reason: string }) {
  return labels[reason] ?? "Indexed";
}

/** 850 ms → "0.9 s", 74 s → "1 min 14 s". */
export function formatDuration({ ms }: { ms: number }) {
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return seconds > 0 ? `${minutes} min ${seconds} s` : `${minutes} min`;
}
