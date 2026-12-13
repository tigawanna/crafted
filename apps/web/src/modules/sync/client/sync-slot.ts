/* The fixed UTC sync slot every device shares (background sync and the access cache). */

/**
 * Sync at :00, :15, :30 and :45 UTC on every device. Nest scales to zero and
 * is billed while awake; when every client syncs in the same window, one
 * wake-up serves them all. The jitter spreads one slot's burst over 30 s.
 */
export const SYNC_SLOT = { everyMs: 15 * 60_000, jitterMs: 30_000 };

/** The start of the next slot after `now`, in epoch ms. */
export function nextSlotAt({ now = Date.now() }: { now?: number } = {}) {
  return (Math.floor(now / SYNC_SLOT.everyMs) + 1) * SYNC_SLOT.everyMs;
}
