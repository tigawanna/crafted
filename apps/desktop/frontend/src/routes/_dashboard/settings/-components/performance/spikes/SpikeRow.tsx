/* One spike in words: what peaked, for how long, when, and what was running.
   Used under the timeline for the clicked dot and in the full list. */
import { formatBytes, formatPercent } from "@/modules/telemetry/samples";
import type { Spike } from "@/modules/telemetry/telemetry-client";
import { getRelativeTimeString } from "@repo/utils/date-helpers";

export function spikeHeadline({
  spike,
}: {
  spike: Pick<Spike, "kind" | "peakCpu" | "peakRss"> & Partial<Spike>;
}) {
  if (spike.kind === "exit") {
    return `Closed without shutting down (crash or killed) · last seen at ${formatPercent({ value: spike.peakCpu })} CPU, ${formatBytes({ bytes: spike.peakRss })}`;
  }
  if (spike.kind === "cpu") {
    return `CPU ${formatPercent({ value: spike.peakCpu })} (usual ${formatPercent({ value: spike.baselineCpu ?? 0 })})`;
  }
  return `Memory ${formatBytes({ bytes: spike.peakRss })} (usual ${formatBytes({ bytes: spike.baselineRss ?? 0 })})`;
}

export function SpikeRow({ spike }: { spike: Spike }) {
  const seconds = Math.max(2, Math.round((spike.endedAt - spike.at) / 1000));
  const activities = spike.activities ?? [];
  return (
    <div className="flex flex-col gap-0.5 py-2 text-sm">
      <div className="flex items-baseline gap-3">
        <span className="font-medium">{spikeHeadline({ spike })}</span>
        {spike.kind === "exit" ? null : (
          <span className="text-xs text-muted-foreground">for {seconds}s</span>
        )}
        <span className="ml-auto text-xs text-muted-foreground">
          {getRelativeTimeString(spike.at)}
        </span>
      </div>
      <span className="text-xs text-muted-foreground">
        {activities.length > 0 ? activities.join(", ") : "Nothing marked as running"}
      </span>
    </div>
  );
}
