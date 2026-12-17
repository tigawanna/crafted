/** Small formatters for status sentences: the model repeats these as they are. */

export function formatBytes({ bytes }: { bytes: number }) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.round(bytes / 1024 ** 2)} MB`;
}

export function formatMs({ ms }: { ms: number }) {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;
}

export function formatAgo({ at, now }: { at: number; now: number }) {
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

export function plural({ count, one, many }: { count: number; one: string; many: string }) {
  return `${count} ${count === 1 ? one : many}`;
}

export function median({ values }: { values: ReadonlyArray<number> }) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  return sorted.length % 2 ? upper : ((sorted[middle - 1] ?? upper) + upper) / 2;
}

export const round1 = (value: number) => Math.round(value * 10) / 10;
