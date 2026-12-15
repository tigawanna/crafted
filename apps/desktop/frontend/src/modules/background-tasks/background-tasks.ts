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
  state: "running" | "failed";
  /** Where the full story is: a settings hash such as "embedding-activity". */
  href: string;
};

const indexTitles: Record<string, string> = {
  edits: "Indexing your edits",
  manual: "Re-indexing the library",
  schedule: "Scheduled re-index",
  startup: "Catching up the index",
};

function percentOf({ done, total }: { done: number; total: number }) {
  return total > 0 ? Math.min(100, Math.round((done / total) * 100)) : undefined;
}

function modelTask({ progress }: { progress: Progress | undefined }): BackgroundTask | null {
  if (!progress) return null;
  const href = "embedding-models";
  if (progress.phase === "checking") {
    return {
      id: "model",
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
      title: "Model download failed",
      detail: "Try again from Settings",
      state: "failed",
      href,
    };
  }
  return null;
}

function indexTask({ index }: { index: IndexStatus | undefined }): BackgroundTask | null {
  if (!index) return null;
  const href = "embedding-activity";
  if (index.running) {
    const detail = index.total > 0 ? `${index.done} of ${index.total}` : "Looking for changes";
    return {
      id: "index",
      title: indexTitles[index.reason ?? ""] ?? "Indexing",
      detail,
      percent: percentOf({ done: index.done, total: index.total }),
      state: "running",
      href,
    };
  }
  if (index.error) {
    return { id: "index", title: "Indexing stopped", detail: index.error, state: "failed", href };
  }
  return null;
}

/** Everything running or failed right now, most important first. */
export function backgroundTasks({
  progress,
  index,
}: {
  progress: Progress | undefined;
  index: IndexStatus | undefined;
}): BackgroundTask[] {
  const tasks = [modelTask({ progress }), indexTask({ index })].filter(
    (task): task is BackgroundTask => task !== null,
  );
  // A failure stays visible, but what is moving now reads first.
  return tasks.sort((a, b) => Number(a.state === "failed") - Number(b.state === "failed"));
}
