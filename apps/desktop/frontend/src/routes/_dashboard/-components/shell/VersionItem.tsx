/* The version at the right end of the status bar, always shown. When a newer
   release is out it turns into an "update" chip; either way a click opens a
   small popover with the details and a link to Settings → About. */
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { versionInfoQueryOptions } from "@/modules/releases/queries";
import { releasesClient } from "@/modules/releases/releases-client";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpCircle } from "lucide-react";
import { useState } from "react";

export function VersionItem({ itemClass }: { itemClass: string }) {
  const { data: info } = useQuery(versionInfoQueryOptions);
  const [open, setOpen] = useState(false);
  if (!info) return null;
  const label = info.devBuild ? "dev build" : `v${info.current}`;
  const update = info.updateAvailable ? info.latest : undefined;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={update ? `${itemClass} text-primary` : itemClass}
          title={update ? `Version ${update.version} is available` : "Version"}
          data-test="desktop-status-version"
        >
          {update ? <ArrowUpCircle className="size-3" aria-hidden /> : null}
          <span>{update ? `${label} → v${update.version}` : label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="flex w-72 flex-col gap-3 p-3 text-sm">
        <div className="flex flex-col gap-0.5">
          <span className="font-medium">
            {info.devBuild ? "Development build" : `Version ${info.current}`}
          </span>
          <span className="text-xs text-muted-foreground">
            {update ? `Version ${update.version} is available.` : "No newer release."}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/settings"
            hash="about"
            className="text-xs text-muted-foreground hover:text-base-content"
            onClick={() => setOpen(false)}
          >
            Versions and updates
          </Link>
          {update && info.canSelfUpdate ? (
            <Button size="xs" onClick={() => void releasesClient.installUpdate()}>
              Update now
            </Button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
