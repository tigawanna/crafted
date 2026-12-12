/* The Go store's sync status, read by the status bar, the Settings sync card and
   the events page. One query key, so they share one cached value. */
import { queryOptions } from "@tanstack/react-query";
import { goStoreClient } from "@/data-access-layer/app-db/go/store-client";

export const STORE_STATUS_KEY = ["desktop-store-status"];

export const storeStatusQueryOptions = queryOptions({
  queryKey: STORE_STATUS_KEY,
  queryFn: () => goStoreClient.status(),
  refetchInterval: 5000,
});
