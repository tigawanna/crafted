/* The last 10 minutes, one point per 2 s sample: CPU split between the Go
   process and the page's WebView, and total memory. */
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  recentSamplesQueryOptions,
  telemetrySettingsQueryOptions,
} from "@/modules/telemetry/queries";
import { formatBytes, formatPercent } from "@/modules/telemetry/samples";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { SettingsCard } from "../SettingsCard";
import { clockTime } from "./time-format";

const cpuConfig = {
  appCpuPercent: { label: "App (Go)", color: "var(--color-primary)" },
  webviewCpuPercent: { label: "Page (WebView)", color: "var(--color-secondary)" },
} satisfies ChartConfig;

const memoryConfig = {
  memoryMb: { label: "Memory (MB)", color: "var(--color-accent)" },
} satisfies ChartConfig;

export function LiveCard() {
  const { data: samples = [] } = useQuery(recentSamplesQueryOptions);
  const { data: settings } = useQuery(telemetrySettingsQueryOptions);
  const off = settings?.monitor === false;
  const latest = samples.at(-1);
  const points = samples.map((sample) => ({
    at: sample.at,
    appCpuPercent: sample.appCpuPercent,
    webviewCpuPercent: sample.webviewCpuPercent,
    memoryMb: Math.round(sample.rssBytes / (1024 * 1024)),
  }));
  return (
    <SettingsCard
      id="performance"
      title="Live"
      description="This app's share of your CPU (all cores = 100%) and its memory, sampled every 2 seconds."
    >
      {latest ? (
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4" data-test="perf-live-stats">
          <Stat label="CPU" value={formatPercent({ value: latest.cpuPercent })} />
          <Stat label="Memory" value={formatBytes({ bytes: latest.rssBytes })} />
          <Stat label="Go heap" value={formatBytes({ bytes: latest.goHeapBytes })} />
          <Stat label="Processes" value={String(latest.processes)} />
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">
          {off
            ? "The performance monitor is off. Turn it on under Performance data below."
            : "Waiting for the first sample…"}
        </p>
      )}
      {latest?.activities?.length ? (
        <p className="text-xs text-muted-foreground">Running: {latest.activities.join(", ")}</p>
      ) : null}
      <ChartContainer config={cpuConfig} className="aspect-auto h-40 w-full">
        <AreaChart data={points} margin={{ left: 0, right: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="at" tickFormatter={(at: number) => clockTime({ at })} minTickGap={48} />
          <YAxis width={36} tickFormatter={(value: number) => `${value}%`} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) => clockTime({ at: payload[0]?.payload?.at ?? 0 })}
              />
            }
          />
          <Area
            dataKey="appCpuPercent"
            stackId="cpu"
            type="monotone"
            isAnimationActive={false}
            stroke="var(--color-appCpuPercent)"
            fill="var(--color-appCpuPercent)"
            fillOpacity={0.3}
          />
          <Area
            dataKey="webviewCpuPercent"
            stackId="cpu"
            type="monotone"
            isAnimationActive={false}
            stroke="var(--color-webviewCpuPercent)"
            fill="var(--color-webviewCpuPercent)"
            fillOpacity={0.3}
          />
        </AreaChart>
      </ChartContainer>
      <ChartContainer config={memoryConfig} className="aspect-auto h-28 w-full">
        <LineChart data={points} margin={{ left: 0, right: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="at" tickFormatter={(at: number) => clockTime({ at })} minTickGap={48} />
          <YAxis width={36} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Line
            dataKey="memoryMb"
            type="monotone"
            dot={false}
            isAnimationActive={false}
            stroke="var(--color-memoryMb)"
          />
        </LineChart>
      </ChartContainer>
    </SettingsCard>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-medium tabular-nums">{value}</dd>
    </div>
  );
}
