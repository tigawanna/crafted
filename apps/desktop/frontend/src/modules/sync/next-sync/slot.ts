/* Background sync runs on fixed UTC slots: multiples of the slot length since
   the Unix epoch (15 min gives :00, :15, :30, :45), each run starting up to
   `jitterMs` after its slot. Go uses the same rule (store/autosync.go), so the
   page can work out every slot from the slot length alone. */

/** Where `now` sits relative to the slots. */
export type SlotPosition = {
  /** The next slot strictly after now, in epoch ms. */
  nextAt: number;
  /** ms until nextAt. */
  remainingMs: number;
  /** True in the jitter window just after a slot, while that run may still start. */
  startingSoon: boolean;
};

export function slotPosition({
  now,
  slotMs,
  jitterMs,
}: {
  now: number;
  slotMs: number;
  jitterMs: number;
}): SlotPosition {
  const lastAt = Math.floor(now / slotMs) * slotMs;
  const nextAt = lastAt + slotMs;
  return { nextAt, remainingMs: nextAt - now, startingSoon: now - lastAt < jitterMs };
}

/** "14:05" under an hour, "1:02:03" above; rounds up so it never shows 0:00 early. */
export function formatCountdown({ ms }: { ms: number }): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`;
  return `${minutes}:${seconds}`;
}
