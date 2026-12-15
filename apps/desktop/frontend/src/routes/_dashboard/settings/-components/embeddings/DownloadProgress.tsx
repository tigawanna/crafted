/* One line of model or runtime download progress, shown while Go reports it. */
import { Progress as ProgressBar } from "@/components/ui/progress";
import type { Progress } from "@/modules/embeddings/embeddings-client";
import { formatBytes } from "@/modules/embeddings/format";

export function DownloadProgress({ progress }: { progress: Progress | null }) {
  if (!progress) return null;
  if (progress.phase === "failed") {
    return <p className="text-sm text-error">The last download failed. Try again.</p>;
  }
  if (progress.phase !== "downloading" && progress.phase !== "checking") return null;
  const percent = progress.total > 0 ? Math.round((progress.bytes / progress.total) * 100) : 0;
  const label =
    progress.phase === "checking"
      ? "Checking the LiteRT runtime…"
      : `Downloading ${progress.file ?? ""} — ${formatBytes({ bytes: progress.bytes })} of ${formatBytes({ bytes: progress.total })}`;
  return (
    <div className="flex flex-col gap-1" data-test="embedding-download-progress">
      <p className="text-sm text-muted-foreground">{label}</p>
      <ProgressBar value={percent} />
    </div>
  );
}
