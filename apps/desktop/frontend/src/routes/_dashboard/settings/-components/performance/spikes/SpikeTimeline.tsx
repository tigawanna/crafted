/* The spikes timeline: time runs left to right; the upper lane is CPU, the
   lower memory. Lines are the per-minute medians, dots the spikes at their
   peak, and red verticals the times the app closed without shutting down.
   Dots and markers are buttons laid over the SVG (so they stay round while
   the lines stretch); clicking one shows what was running then. */
import {
  CPU_LANE,
  MEMORY_LANE,
  TIMELINE_HEIGHT,
  laneTop,
  laneY,
  segments,
  xPercent,
  type Lane,
} from "./timeline-scale";

export type TimelineMinute = { minute: number; cpuMedian: number; rssMedian: number };
export type TimelineSpike = {
  id: number;
  at: number;
  kind: string;
  peakCpu: number;
  peakRss: number;
};

const VIEW_WIDTH = 1000;

export function SpikeTimeline({
  minutes,
  spikes,
  from,
  to,
  selectedId,
  onSelect,
  describe,
}: {
  minutes: TimelineMinute[];
  spikes: TimelineSpike[];
  from: number;
  to: number;
  selectedId: number | null;
  onSelect: (next: { id: number | null }) => void;
  /** One line about a spike, for its hover title and accessible name. */
  describe: (spike: TimelineSpike) => string;
}) {
  const cpuTop = laneTop({
    values: [...minutes.map((m) => m.cpuMedian), ...spikes.map((s) => s.peakCpu)],
  });
  const rssTop = laneTop({
    values: [...minutes.map((m) => m.rssMedian), ...spikes.map((s) => s.peakRss)],
  });
  const at = (minute: TimelineMinute) => ({ at: minute.minute, minute });
  const runs = segments({ points: minutes.map(at) });
  const line = (pick: (m: TimelineMinute) => number, top: number, lane: Lane) =>
    runs.map((run) =>
      run
        .map((point) => {
          const x = (xPercent({ at: point.at, from, to }) / 100) * VIEW_WIDTH;
          return `${x},${laneY({ value: pick(point.minute), top, lane })}`;
        })
        .join(" "),
    );

  function place(spike: TimelineSpike) {
    if (spike.kind === "memory")
      return laneY({ value: spike.peakRss, top: rssTop, lane: MEMORY_LANE });
    return laneY({ value: spike.peakCpu, top: cpuTop, lane: CPU_LANE });
  }

  return (
    <div
      className="relative w-full rounded border border-base-content/10"
      style={{ height: TIMELINE_HEIGHT }}
      data-test="perf-spikes-timeline"
    >
      <svg
        viewBox={`0 0 ${VIEW_WIDTH} ${TIMELINE_HEIGHT}`}
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
        aria-hidden
      >
        <line x1={0} x2={VIEW_WIDTH} y1={84} y2={84} className="stroke-base-content/10" />
        {line((m) => m.cpuMedian, cpuTop, CPU_LANE).map((points) => (
          <Polyline key={`cpu-${points}`} points={points} className="text-primary" />
        ))}
        {line((m) => m.rssMedian, rssTop, MEMORY_LANE).map((points) => (
          <Polyline key={`rss-${points}`} points={points} className="text-secondary" />
        ))}
      </svg>
      <span className="absolute top-1 left-1.5 text-[10px] text-muted-foreground">CPU</span>
      <span className="absolute top-[86px] left-1.5 text-[10px] text-muted-foreground">Memory</span>
      {spikes.map((spike) => (
        <SpikeMark
          key={spike.id}
          spike={spike}
          left={xPercent({ at: spike.at, from, to })}
          top={place(spike)}
          selected={spike.id === selectedId}
          label={describe(spike)}
          onClick={() => onSelect({ id: spike.id === selectedId ? null : spike.id })}
        />
      ))}
    </div>
  );
}

function Polyline({ points, className }: { points: string; className: string }) {
  return (
    <polyline
      points={points}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      vectorEffect="non-scaling-stroke"
    />
  );
}

function SpikeMark({
  spike,
  left,
  top,
  selected,
  label,
  onClick,
}: {
  spike: TimelineSpike;
  left: number;
  top: number;
  selected: boolean;
  label: string;
  onClick: () => void;
}) {
  const ring = selected ? "ring-2 ring-base-content" : "";
  if (spike.kind === "exit") {
    return (
      <button
        type="button"
        title={label}
        aria-label={label}
        aria-pressed={selected}
        onClick={onClick}
        className={`absolute inset-y-0 w-2 -translate-x-1/2 cursor-pointer ${ring}`}
        style={{ left: `${left}%` }}
        data-test="perf-spike-exit"
      >
        <span className="mx-auto block h-full w-0.5 bg-error" />
      </button>
    );
  }
  const colour = spike.kind === "memory" ? "bg-info" : "bg-warning";
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={selected}
      onClick={onClick}
      className={`absolute size-2.5 -translate-1/2 cursor-pointer rounded-full border border-base-100 ${colour} ${ring}`}
      style={{ left: `${left}%`, top }}
      data-test="perf-spike-dot"
    />
  );
}
