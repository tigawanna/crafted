/* Three small gauges for the whole computer while embedding runs: CPU, memory
   and GPU, read from Go every 2 s (internal/telemetry/machine.go). */
import { Progress } from "@/components/ui/progress";
import { formatBytes, formatPercent } from "@/modules/telemetry/samples";
import { machineLoadQueryOptions } from "@/modules/telemetry/queries";
import type { MachineLoad } from "@/modules/telemetry/telemetry-client";
import { useQuery } from "@tanstack/react-query";
import { Cpu, MemoryStick, MonitorCog, type LucideIcon } from "lucide-react";

type Gauge = { label: string; icon: LucideIcon; value?: number; detail: string };

function gauges({ load }: { load: MachineLoad | undefined }): Gauge[] {
  if (!load) {
    return [
      { label: "CPU", icon: Cpu, detail: "Reading…" },
      { label: "Memory", icon: MemoryStick, detail: "Reading…" },
      { label: "GPU", icon: MonitorCog, detail: "Reading…" },
    ];
  }
  const memory = load.memTotalBytes > 0 ? (load.memUsedBytes / load.memTotalBytes) * 100 : 0;
  const gpu = load.gpu;
  let gpuDetail = "No GPU reported";
  if (gpu && gpu.hasPercent) gpuDetail = gpu.name;
  if (gpu && !gpu.hasPercent) gpuDetail = `${gpu.name} · usage not reported`;
  return [
    {
      label: "CPU",
      icon: Cpu,
      value: load.cpuPercent,
      detail: `${load.cores} threads · app ${formatPercent({ value: load.appCpuPercent })}`,
    },
    {
      label: "Memory",
      icon: MemoryStick,
      value: memory,
      detail: `${formatBytes({ bytes: load.memUsedBytes })} of ${formatBytes({ bytes: load.memTotalBytes })}`,
    },
    {
      label: "GPU",
      icon: MonitorCog,
      value: gpu?.hasPercent ? gpu.percent : undefined,
      detail: gpuDetail,
    },
  ];
}

export function MachineWidgets() {
  const { data: load } = useQuery(machineLoadQueryOptions);
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" data-test="machine-widgets">
      {gauges({ load }).map((gauge) => (
        <div
          key={gauge.label}
          className="flex flex-col gap-1.5 rounded-lg ring-1 ring-base-content/10 ring-inset p-2.5"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <gauge.icon className="size-3.5" aria-hidden />
              {gauge.label}
            </span>
            <span className="font-medium tabular-nums">
              {gauge.value === undefined ? "–" : formatPercent({ value: gauge.value })}
            </span>
          </div>
          <Progress value={gauge.value ?? 0} className="h-1" />
          <span className="truncate text-[11px] text-muted-foreground" title={gauge.detail}>
            {gauge.detail}
          </span>
        </div>
      ))}
    </div>
  );
}
