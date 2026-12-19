/* Settings → About: the version running, the newest release, and the five
   before this one. An earlier version downloads into the Downloads folder;
   installing it is up to the user, since a running app can't swap itself for
   an older build. */
import { Button } from "@/components/ui/button";
import { versionInfoQueryOptions, VERSION_INFO_KEY } from "@/modules/releases/queries";
import { releasesClient } from "@/modules/releases/releases-client";
import { getRelativeTimeString } from "@repo/utils/date-helpers";
import { useMutation, useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { SettingsCard } from "../SettingsCard";
import { PreviousVersionRow } from "./PreviousVersionRow";
import { UpdateBanner } from "./UpdateBanner";

export function VersionCard() {
  const info = useQuery(versionInfoQueryOptions);
  const refresh = useMutation({
    mutationFn: () => releasesClient.refresh(),
    meta: { invalidates: [VERSION_INFO_KEY] },
  });
  const data = info.data;
  const current = data?.devBuild ? "a development build" : `version ${data?.current ?? "…"}`;
  return (
    <SettingsCard id="about" title="Version" description={`You are running ${current}.`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {data?.checkedAt
            ? `Checked GitHub ${getRelativeTimeString(data.checkedAt)}.`
            : "Not checked yet."}
          {data?.error ? ` Last check failed: ${data.error}` : ""}
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={refresh.isPending}
          onClick={() => refresh.mutate()}
          data-test="desktop-check-updates"
        >
          <RefreshCw
            className={refresh.isPending ? "size-3.5 animate-spin" : "size-3.5"}
            aria-hidden
          />
          Check for updates
        </Button>
      </div>
      {data ? <UpdateBanner info={data} /> : null}
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Earlier versions</h3>
        {data && data.previous.length === 0 ? (
          <p className="text-sm text-muted-foreground">No earlier releases to go back to.</p>
        ) : null}
        <ul className="flex flex-col divide-y divide-base-content/5 rounded-lg ring-1 ring-base-content/10 ring-inset">
          {(data?.previous ?? []).map((release) => (
            <PreviousVersionRow key={release.version} release={release} />
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          Going back saves the older build in your Downloads folder. Quit this app before you run
          it; on Windows and macOS you may need to uninstall this version first. Your data stays
          where it is, but an older version may not understand changes a newer one made.
        </p>
      </div>
    </SettingsCard>
  );
}
