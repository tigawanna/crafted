/* "Next sync in 13:50" beside the pending count. Local edits wait for the next
   slot, so this tells the user when they go out without pressing Sync now.
   It pulses in the last few seconds and while the slot's run is starting. */
import { formatCountdown } from "@/modules/sync/next-sync/slot";
import { useNextSync } from "@/modules/sync/next-sync/use-next-sync";
import { Clock } from "lucide-react";

const PULSE_MS = 10_000;

export function NextSyncCountdown({ syncing }: { syncing: boolean }) {
  const next = useNextSync();
  // A run in progress already shows "Syncing…" beside this.
  if (next.state === "loading" || syncing) return null;

  if (next.state === "refused") {
    return (
      <span
        className="text-warning flex items-center gap-1.5 text-sm whitespace-nowrap"
        title={`${next.reason} Your changes stay on this computer and upload once sync is allowed.`}
        data-test="events-next-sync"
      >
        <Clock className="size-4" />
        Sync paused: {next.reason}
      </span>
    );
  }

  if (next.state === "off") {
    return (
      <span
        className="text-muted-foreground flex items-center gap-1.5 text-sm whitespace-nowrap"
        title="Background sync is paused. Sign in, and turn sync on in Settings, to sync every 15 minutes."
        data-test="events-next-sync"
      >
        <Clock className="size-4" />
        Auto-sync paused
      </span>
    );
  }

  const minutes = Math.round(next.slotMs / 60_000);
  const at = new Date(next.nextAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const title = `Next background sync at ${at}, up to ${next.jitterMs / 1000} s after. It runs every ${minutes} minutes on the same clock for every device. Sync now sends changes at once.`;
  const pulsing = next.startingSoon || next.remainingMs <= PULSE_MS;

  return (
    <span
      className={`flex items-center gap-1.5 text-sm whitespace-nowrap tabular-nums ${pulsing ? "text-primary animate-pulse" : "text-muted-foreground"}`}
      title={title}
      data-test="events-next-sync"
    >
      <Clock className="size-4" />
      {next.startingSoon
        ? "Syncing shortly…"
        : `Next sync in ${formatCountdown({ ms: next.remainingMs })}`}
    </span>
  );
}
