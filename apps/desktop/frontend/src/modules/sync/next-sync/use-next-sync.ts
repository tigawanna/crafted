/* The next background sync, ticking once a second. Go supplies the slot
   length and whether slot runs will happen (signed in, sync on, a server);
   the countdown itself is worked out here, so no refetch is needed per slot. */
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { goStoreClient } from "@/data-access-layer/app-db/go/store-client";
import { STORE_STATUS_KEY } from "../store-status";
import { slotPosition, type SlotPosition } from "./slot";

/* Nested under the status key: React Query invalidates by prefix, so every
   mutation that invalidates STORE_STATUS_KEY (sync switch, server change,
   Sync now) refreshes the schedule too. */
export const SYNC_SCHEDULE_KEY = [...STORE_STATUS_KEY, "schedule"];

export const syncScheduleQueryOptions = queryOptions({
  queryKey: SYNC_SCHEDULE_KEY,
  queryFn: () => goStoreClient.syncSchedule(),
  // `active` follows sign-in, the sync switch and the server choice.
  refetchInterval: 10_000,
});

export type NextSync =
  | { state: "loading" }
  | { state: "off" }
  /** The server refused sync at the last check; `reason` is a sentence for the UI. */
  | { state: "refused"; reason: string }
  | ({ state: "scheduled"; slotMs: number; jitterMs: number } & SlotPosition);

export function useNextSync(): NextSync {
  const { data: schedule } = useQuery(syncScheduleQueryOptions);
  const [now, setNow] = useState(() => Date.now());
  const active = schedule?.active === true;

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);

  if (!schedule) return { state: "loading" };
  if (schedule.paused) return { state: "refused", reason: schedule.paused };
  if (!active) return { state: "off" };
  const slotMs = schedule.slotSeconds * 1000;
  const jitterMs = schedule.jitterSeconds * 1000;
  return { state: "scheduled", slotMs, jitterMs, ...slotPosition({ now, slotMs, jitterMs }) };
}
