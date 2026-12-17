/* CPU and memory spikes and unclean exits (crashes), newest first, each with
   what was running then. */
import { spikesQueryOptions } from "@/modules/telemetry/queries";
import { formatBytes, formatPercent } from "@/modules/telemetry/samples";
import type { Spike } from "@/modules/telemetry/telemetry-client";
import { getRelativeTimeString } from "@repo/utils/date-helpers";
import { useQuery } from "@tanstack/react-query";
import { SettingsCard } from "../SettingsCard";

export function SpikesCard() {
  const { data: spikes = [] } = useQuery(spikesQueryOptions);
  return (
    <SettingsCard
      id="performance-spikes"
      title="Spikes"
      description="Moments CPU or memory jumped well above the last few minutes' median, times the app closed without shutting down, and what it was doing."
    >
      {spikes.length === 0 ? (
        <p className="text-sm text-muted-foreground">No spikes recorded.</p>
      ) : (
        <ul
          className="flex flex-col divide-y divide-base-content/5 text-sm"
          data-test="perf-spikes"
        >
          {spikes.map((spike) => (
            <SpikeRow key={`${spike.at}-${spike.kind}`} spike={spike} />
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}

function spikeHeadline({ spike }: { spike: Spike }) {
  if (spike.kind === "exit") {
    return `Closed without shutting down (crash or killed) · last seen at ${formatPercent({ value: spike.peakCpu })} CPU, ${formatBytes({ bytes: spike.peakRss })}`;
  }
  if (spike.kind === "cpu") {
    return `CPU ${formatPercent({ value: spike.peakCpu })} (usual ${formatPercent({ value: spike.baselineCpu })})`;
  }
  return `Memory ${formatBytes({ bytes: spike.peakRss })} (usual ${formatBytes({ bytes: spike.baselineRss })})`;
}

function SpikeRow({ spike }: { spike: Spike }) {
  const seconds = Math.max(2, Math.round((spike.endedAt - spike.at) / 1000));
  const peak = spikeHeadline({ spike });
  const activities = spike.activities ?? [];
  return (
    <li className="flex flex-col gap-0.5 py-2">
      <div className="flex items-baseline gap-3">
        <span className="font-medium">{peak}</span>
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
    </li>
  );
}
