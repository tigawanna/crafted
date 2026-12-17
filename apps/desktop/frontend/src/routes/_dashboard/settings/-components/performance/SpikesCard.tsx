/* CPU and memory spikes, newest first, each with what was running then. */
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
      description="Moments CPU or memory jumped well above the last few minutes' median, and what the app was doing."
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

function SpikeRow({ spike }: { spike: Spike }) {
  const seconds = Math.max(2, Math.round((spike.endedAt - spike.at) / 1000));
  const peak =
    spike.kind === "cpu"
      ? `CPU ${formatPercent({ value: spike.peakCpu })} (usual ${formatPercent({ value: spike.baselineCpu })})`
      : `Memory ${formatBytes({ bytes: spike.peakRss })} (usual ${formatBytes({ bytes: spike.baselineRss })})`;
  const activities = spike.activities ?? [];
  return (
    <li className="flex flex-col gap-0.5 py-2">
      <div className="flex items-baseline gap-3">
        <span className="font-medium">{peak}</span>
        <span className="text-xs text-muted-foreground">for {seconds}s</span>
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
