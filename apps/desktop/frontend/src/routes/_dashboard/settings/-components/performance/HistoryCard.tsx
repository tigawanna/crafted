/* Per-minute history (median and p95 CPU, median memory) and how the minutes
   spread across CPU bands. Saved history spans up to the retention window;
   with saving off it covers this session only. */
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { historyQueryOptions, telemetrySettingsQueryOptions } from "@/modules/telemetry/queries";
import { cpuHistogram, formatBytes, formatPercent, typicalCpu } from "@/modules/telemetry/samples";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { SettingsCard } from "../SettingsCard";
import { clockTime, dayTime } from "./time-format";

const RANGES = [
  { hours: 1, label: "Last hour" },
  { hours: 24, label: "Last 24 hours" },
  { hours: 24 * 7, label: "Last 7 days" },
];

const lineConfig = {
  cpuMedian: { label: "Median CPU", color: "var(--color-primary)" },
  cpuP95: { label: "p95 CPU", color: "var(--color-warning)" },
} satisfies ChartConfig;

const barConfig = {
  minutes: { label: "Minutes", color: "var(--color-primary)" },
} satisfies ChartConfig;

export function HistoryCard() {
  const [hours, setHours] = useState(24);
  const { data: minutes = [] } = useQuery(historyQueryOptions({ hours }));
  const { data: settings } = useQuery(telemetrySettingsQueryOptions);
  const format = hours > 24 ? dayTime : clockTime;
  const peakRss = minutes.reduce((peak, m) => Math.max(peak, m.rssMax), 0);
  return (
    <SettingsCard
      id="performance-history"
      title="History"
      description={
        settings?.keepHistory
          ? `Per-minute summaries, kept for ${settings.retentionDays} days.`
          : "Per-minute summaries for this session only (saving is off below)."
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" data-test="perf-history-summary">
          {minutes.length === 0
            ? "No full minute recorded yet."
            : `Typical CPU ${formatPercent({ value: typicalCpu({ minutes }) })} · peak memory ${formatBytes({ bytes: peakRss })} · ${minutes.length} minutes`}
        </p>
        <NativeSelect
          aria-label="History range"
          value={String(hours)}
          onChange={(event) => setHours(Number(event.target.value))}
        >
          {RANGES.map((range) => (
            <NativeSelectOption key={range.hours} value={String(range.hours)}>
              {range.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <ChartContainer config={lineConfig} className="aspect-auto h-40 w-full">
        <LineChart data={minutes} margin={{ left: 0, right: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="minute" tickFormatter={(at: number) => format({ at })} minTickGap={48} />
          <YAxis width={36} tickFormatter={(value: number) => `${value}%`} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Line
            dataKey="cpuMedian"
            dot={false}
            isAnimationActive={false}
            stroke="var(--color-cpuMedian)"
          />
          <Line
            dataKey="cpuP95"
            dot={false}
            isAnimationActive={false}
            stroke="var(--color-cpuP95)"
            strokeDasharray="4 3"
          />
        </LineChart>
      </ChartContainer>
      <div className="flex flex-col gap-1">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Minutes by median CPU
        </h3>
        <ChartContainer config={barConfig} className="aspect-auto h-32 w-full">
          <BarChart data={cpuHistogram({ minutes })} margin={{ left: 0, right: 8 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" interval={0} />
            <YAxis width={36} allowDecimals={false} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar
              dataKey="minutes"
              fill="var(--color-minutes)"
              radius={2}
              isAnimationActive={false}
            />
          </BarChart>
        </ChartContainer>
      </div>
    </SettingsCard>
  );
}
