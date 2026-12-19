/* "Version X is out": install it in place when this build has the updater,
   otherwise open the release page. */
import { Button } from "@/components/ui/button";
import { openExternal } from "@/modules/desktop-shell/open-external";
import { releasesClient, type VersionInfo } from "@/modules/releases/releases-client";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation } from "@tanstack/react-query";
import { ArrowUpCircle, Check } from "lucide-react";
import { toast } from "sonner";

export function UpdateBanner({ info }: { info: VersionInfo }) {
  const install = useMutation({
    mutationFn: () => releasesClient.installUpdate(),
    onError: (err: unknown) =>
      toast.error("Could not start the update", { description: unwrapUnknownError(err).message }),
  });
  const latest = info.latest;
  if (!latest || info.devBuild) return null;
  if (!info.updateAvailable) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Check className="size-4 text-success" aria-hidden />
        Up to date.
      </p>
    );
  }
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary/5 p-3 ring-1 ring-primary/40 ring-inset"
      data-test="desktop-update-banner"
    >
      <span className="flex items-center gap-2 text-sm">
        <ArrowUpCircle className="size-4 text-primary" aria-hidden />
        Version {latest.version} is available.
      </span>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" onClick={() => openExternal({ url: latest.pageUrl })}>
          What's new
        </Button>
        {info.canSelfUpdate ? (
          <Button
            size="sm"
            disabled={install.isPending}
            onClick={() => install.mutate()}
            data-test="desktop-install-update"
          >
            Update now
          </Button>
        ) : null}
      </div>
    </div>
  );
}
