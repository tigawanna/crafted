/* Background work the app is doing on its own (model downloads, index passes),
   reduced to one shape the status bar and Settings → Embeddings → Activity
   both render. Pure, so the wording is tested without Wails. */
import type { IndexStatus, Progress } from "@/modules/embeddings/embeddings-client";
import { formatBytes } from "@/modules/embeddings/format";

export type BackgroundTask = {
  id: string;
  title: string;
  detail: string;
  /** 0–100 when the size of the work is known. */
  percent?: number;
  /** "paused": held on purpose, until `until`. */
  state: "running" | "failed" | "paused";
  /** What the task can be told to do from the status bar. */
  kind: "download" | "index";
  /** Where the full story is: a settings hash such as "embedding-activity". */
  href: string;
};

const indexTitles: Record<string, string> = {
  edits: "Indexing your edits",
  manual: "Re-indexing the library",
  schedule: "Scheduled re-index",
  startup: "Catching up the index",
  resume: "Catching up after a pause",
};

/** "15:40", or "Tue 09:00" when the pause runs past today. */
export function formatUntil({ ms, now = Date.now() }: { ms: number; now?: number }) {
  const until = new Date(ms);
  const time = until.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const sameDay = until.toDateString() === new Date(now).toDateString();
  return sameDay ? time : `${until.toLocaleDateString(undefined, { weekday: "short" })} ${time}`;
}

function percentOf({ done, total }: { done: number; total: number }) {
  return total > 0 ? Math.min(100, Math.round((done / total) * 100)) : undefined;
}

function modelTask({ progress }: { progress: Progress | undefined }): BackgroundTask | null {
  if (!progress) return null;
  const href = "embedding-models";
  if (progress.phase === "checking") {
    return {
      id: "model",
      kind: "download",
      title: "Preparing local AI",
      detail: "LiteRT runtime",
      state: "running",
      href,
    };
  }
  if (progress.phase === "downloading") {
    const sizes =
      progress.total > 0
        ? `${formatBytes({ bytes: progress.bytes })} of ${formatBytes({ bytes: progress.total })}`
        : formatBytes({ bytes: progress.bytes });
    return {
      id: "model",
      kind: "download",
      title: `Downloading ${progress.file ?? "model"}`,
      detail: sizes,
      percent: percentOf({ done: progress.bytes, total: progress.total }),
      state: "running",
      href,
    };
  }
  if (progress.phase === "failed") {
    return {
      id: "model",
      kind: "download",
      title: "Model download failed",
      detail: "Try again from Settings",
      state: "failed",
      href,
    };
  }
  return null;
}

function indexTask({
  index,
  now,
}: {
  index: IndexStatus | undefined;
  now: number;
}): BackgroundTask | null {
  if (!index) return null;
  const href = "embedding-index";
  const pausedUntil = index.pausedUntil ?? 0;
  if (pausedUntil > now && !index.running) {
    return {
      id: "index",
      kind: "index",
      title: "Indexing paused",
      detail: `Edits wait until ${formatUntil({ ms: pausedUntil, now })}`,
      state: "paused",
      href,
    };
  }
  if (index.running) {
    const detail = index.total > 0 ? `${index.done} of ${index.total}` : "Looking for changes";
    return {
      id: "index",
      kind: "index",
      title: indexTitles[index.reason ?? ""] ?? "Indexing",
      detail,
      percent: percentOf({ done: index.done, total: index.total }),
      state: "running",
      href,
    };
  }
  if (index.error) {
    return {
      id: "index",
      kind: "index",
      title: "Indexing stopped",
      detail: index.error,
      state: "failed",
      href,
    };
  }
  return null;
}

/** Everything running or failed right now, most important first. */
export function backgroundTasks({
  progress,
  index,
  now = Date.now(),
}: {
  progress: Progress | undefined;
  index: IndexStatus | undefined;
  now?: number;
}): BackgroundTask[] {
  const tasks = [modelTask({ progress }), indexTask({ index, now })].filter(
    (task): task is BackgroundTask => task !== null,
  );
  // What is moving now reads first, then a pause, then a failure.
  const order = { running: 0, paused: 1, failed: 2 };
  return tasks.sort((a, b) => order[a.state] - order[b.state]);
}
