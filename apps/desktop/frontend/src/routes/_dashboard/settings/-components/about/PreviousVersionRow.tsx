/* One earlier release: when it came out, and Download → Show in folder. */
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/modules/embeddings/format";
import { openExternal } from "@/modules/desktop-shell/open-external";
import { releasesClient, type Release } from "@/modules/releases/releases-client";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation } from "@tanstack/react-query";
import { Download, FolderOpen } from "lucide-react";
import { toast } from "sonner";

export function PreviousVersionRow({ release }: { release: Release }) {
  const download = useMutation({
    mutationFn: () => releasesClient.downloadVersion({ version: release.version }),
    onSuccess: (path) =>
      toast.success(`Version ${release.version} downloaded`, {
        description: "Quit this app, then run the file you downloaded.",
        action: { label: "Show", onClick: () => void releasesClient.revealDownload({ path }) },
      }),
    onError: (err: unknown) =>
      toast.error(`Could not download ${release.version}`, {
        description: unwrapUnknownError(err).message,
      }),
  });
  const path = download.data;
  return (
    <li
      className="flex items-center gap-3 px-3 py-2 text-sm"
      data-test={`desktop-version-${release.version}`}
    >
      <button
        type="button"
        className="min-w-0 flex-1 truncate text-left hover:underline"
        onClick={() => openExternal({ url: release.pageUrl })}
        title="Open the release notes"
      >
        <span className="font-medium tabular-nums">{release.version}</span>
        <span className="ml-2 text-xs text-muted-foreground">
          {formatLocaleDate(release.publishedAt)}
          {release.assetSize > 0 ? ` · ${formatBytes({ bytes: release.assetSize })}` : ""}
        </span>
      </button>
      {path ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void releasesClient.revealDownload({ path })}
        >
          <FolderOpen className="size-3.5" aria-hidden />
          Show in folder
        </Button>
      ) : (
        <Button
          variant="outline"
          size="sm"
          disabled={download.isPending || !release.assetName}
          title={release.assetName ? undefined : "No build for this computer in that release"}
          onClick={() => download.mutate()}
        >
          <Download
            className={download.isPending ? "size-3.5 animate-pulse" : "size-3.5"}
            aria-hidden
          />
          {download.isPending ? "Downloading…" : "Download"}
        </Button>
      )}
    </li>
  );
}
