/* Spikes on a timeline: CPU and memory medians as lines, each spike a dot at
   its peak, each unclean exit (crash) a red vertical. Clicking a mark shows
   what was running then; the full list stays below, folded. */
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { historyQueryOptions, spikesQueryOptions } from "@/modules/telemetry/queries";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { SettingsCard } from "../SettingsCard";
import { SpikeRow, spikeHeadline } from "./spikes/SpikeRow";
import { SpikeTimeline } from "./spikes/SpikeTimeline";
import { clockTime, dayTime } from "./time-format";

const RANGES = [
  { hours: 1, label: "Last hour" },
  { hours: 24, label: "Last 24 hours" },
  { hours: 24 * 7, label: "Last 7 days" },
];

export function SpikesCard() {
  const [hours, setHours] = useState(24);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const history = useQuery(historyQueryOptions({ hours }));
  const { data: spikes = [] } = useQuery(spikesQueryOptions);
  // The range ends when the history was fetched, so render stays pure.
  const to = history.dataUpdatedAt || (spikes[0]?.at ?? 0);
  const from = to - hours * 60 * 60 * 1000;
  const inRange = spikes.filter((spike) => spike.at >= from && spike.at <= to);
  const selected = inRange.find((spike) => spike.id === selectedId);
  const format = hours > 24 ? dayTime : clockTime;

  return (
    <SettingsCard
      id="performance-spikes"
      title="Spikes"
      description="Moments CPU or memory jumped well above the last few minutes' median, times the app closed without shutting down, and what it was doing."
    >
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <Legend />
        <NativeSelect
          aria-label="Spikes range"
          value={String(hours)}
          onChange={(event) => {
            setHours(Number(event.target.value));
            setSelectedId(null);
          }}
        >
          {RANGES.map((range) => (
            <NativeSelectOption key={range.hours} value={String(range.hours)}>
              {range.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <SpikeTimeline
        minutes={history.data ?? []}
        spikes={inRange}
        from={from}
        to={to}
        selectedId={selectedId}
        onSelect={({ id }) => setSelectedId(id)}
        describe={(spike) => spikeHeadline({ spike })}
      />
      <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
        <span>{format({ at: from })}</span>
        <span>{format({ at: to })}</span>
      </div>
      <SelectedSpike count={inRange.length} selected={selected} />
      {spikes.length > 0 ? (
        <details className="text-sm" data-test="perf-spikes">
          <summary className="cursor-pointer text-muted-foreground">
            All recorded spikes ({spikes.length})
          </summary>
          <ul className="flex flex-col divide-y divide-base-content/5">
            {spikes.map((spike) => (
              <li key={`${spike.at}-${spike.kind}`}>
                <SpikeRow spike={spike} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </SettingsCard>
  );
}

function SelectedSpike({
  count,
  selected,
}: {
  count: number;
  selected: Parameters<typeof SpikeRow>[0]["spike"] | undefined;
}) {
  if (selected) return <SpikeRow spike={selected} />;
  return (
    <p className="text-sm text-muted-foreground">
      {count === 0
        ? "No spikes in this range."
        : `${count} in this range. Click a dot or a red line to see what was running.`}
    </p>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-3 bg-primary" /> CPU median
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-3 bg-secondary" /> Memory median
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-warning" /> CPU spike
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-info" /> Memory spike
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-0.5 bg-error" /> Crash
      </span>
    </div>
  );
}
