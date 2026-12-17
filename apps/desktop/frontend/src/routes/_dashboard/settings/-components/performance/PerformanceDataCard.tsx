/* The monitor's on/off switch, what gets saved (performance history and
   assistant traces), how long, and a way to clear it. Everything stays on
   this device. */
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import {
  TELEMETRY_HISTORY_KEY,
  TELEMETRY_RECENT_KEY,
  TELEMETRY_SETTINGS_KEY,
  TELEMETRY_SPIKES_KEY,
  telemetrySettingsQueryOptions,
} from "@/modules/telemetry/queries";
import { telemetryClient, type TelemetrySettings } from "@/modules/telemetry/telemetry-client";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { SettingsCard } from "../SettingsCard";

const RETENTION = [1, 7, 14, 30];

export function PerformanceDataCard() {
  const { data: settings } = useQuery(telemetrySettingsQueryOptions);
  const save = useMutation({
    mutationFn: (next: TelemetrySettings) => telemetryClient.setSettings({ settings: next }),
    onError(err: unknown) {
      toast.error("Could not save", { description: unwrapUnknownError(err).message });
    },
    meta: {
      invalidates: [
        TELEMETRY_SETTINGS_KEY,
        TELEMETRY_RECENT_KEY,
        TELEMETRY_HISTORY_KEY,
        TELEMETRY_SPIKES_KEY,
      ],
    },
  });
  const clear = useMutation({
    mutationFn: () => telemetryClient.clearHistory(),
    onSuccess() {
      toast.success("Performance history cleared");
    },
    onError(err: unknown) {
      toast.error("Could not clear", { description: unwrapUnknownError(err).message });
    },
    meta: { invalidates: [TELEMETRY_HISTORY_KEY, TELEMETRY_SPIKES_KEY] },
  });
  if (!settings) return null;
  const update = (patch: Partial<TelemetrySettings>) => save.mutate({ ...settings, ...patch });
  return (
    <SettingsCard
      id="performance-data"
      title="Performance data"
      description="Saved on this device only, in the app's state folder. Nothing is sent anywhere."
    >
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="perf-monitor" className="flex flex-col items-start gap-0.5">
          <span>Performance monitor</span>
          <span className="text-xs font-normal text-muted-foreground">
            Measures this app's CPU and memory every 2 seconds. Off: nothing is measured or
            recorded, and the status bar readout hides.
          </span>
        </Label>
        <Switch
          id="perf-monitor"
          data-test="perf-monitor-switch"
          checked={settings.monitor}
          onCheckedChange={(checked) => update({ monitor: checked })}
        />
      </div>
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="perf-keep-history" className="flex flex-col items-start gap-0.5">
          <span>Save performance history</span>
          <span className="text-xs font-normal text-muted-foreground">
            Off: the live view and this session's history only, gone when the app closes.
          </span>
        </Label>
        <Switch
          id="perf-keep-history"
          disabled={!settings.monitor}
          checked={settings.keepHistory}
          onCheckedChange={(checked) => update({ keepHistory: checked })}
        />
      </div>
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="perf-keep-runs" className="flex flex-col items-start gap-0.5">
          <span>Save assistant run traces</span>
          <span className="text-xs font-normal text-muted-foreground">
            Tool calls, their errors and a trimmed copy of the chat, to find what fails.
          </span>
        </Label>
        <Switch
          id="perf-keep-runs"
          checked={settings.keepAgentRuns}
          onCheckedChange={(checked) => update({ keepAgentRuns: checked })}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Label htmlFor="perf-retention">Keep for</Label>
        <NativeSelect
          id="perf-retention"
          value={String(settings.retentionDays)}
          onChange={(event) => update({ retentionDays: Number(event.target.value) })}
        >
          {RETENTION.map((days) => (
            <NativeSelectOption key={days} value={String(days)}>
              {days === 1 ? "1 day" : `${days} days`}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div>
        <Button
          variant="outline"
          size="sm"
          disabled={clear.isPending}
          onClick={() => clear.mutate()}
        >
          Clear performance history
        </Button>
      </div>
    </SettingsCard>
  );
}
