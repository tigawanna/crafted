/* Status bar readout of the app's own CPU and memory, from the 2 s samples Go
   pushes (internal/telemetry). Clicking opens Settings → Performance. */
import {
  recentSamplesQueryOptions,
  telemetrySettingsQueryOptions,
} from "@/modules/telemetry/queries";
import { formatBytes, formatPercent } from "@/modules/telemetry/samples";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Activity } from "lucide-react";

export function PerfItem({ itemClass }: { itemClass: string }) {
  const { data: samples } = useQuery(recentSamplesQueryOptions);
  const { data: settings } = useQuery(telemetrySettingsQueryOptions);
  const latest = samples?.at(-1);
  // Hidden while the monitor is off (Settings → Performance) or before the
  // first sample.
  if (!latest || settings?.monitor === false) return null;
  const busy = latest.activities ?? [];
  const title = [
    `App ${formatPercent({ value: latest.appCpuPercent })} · page ${formatPercent({ value: latest.webviewCpuPercent })} of all cores`,
    `Memory ${formatBytes({ bytes: latest.rssBytes })} across ${latest.processes} processes`,
    busy.length > 0 ? `Running: ${busy.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <Link
      to="/settings"
      hash="performance"
      className={itemClass}
      title={title}
      data-test="desktop-status-perf"
    >
      <Activity className="size-3" aria-hidden />
      <span className="tabular-nums">
        {formatPercent({ value: latest.cpuPercent })} · {formatBytes({ bytes: latest.rssBytes })}
      </span>
    </Link>
  );
}
