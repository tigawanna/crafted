/* React Query options for versions: the status bar item and Settings → About. */
import { queryOptions } from "@tanstack/react-query";
import { releasesClient } from "./releases-client";

export const VERSION_INFO_KEY = ["releases", "info"];

/** Go caches GitHub's answer for an hour; asking again sooner is free. */
export const versionInfoQueryOptions = queryOptions({
  queryKey: VERSION_INFO_KEY,
  queryFn: () => releasesClient.info(),
  staleTime: 30 * 60_000,
  refetchInterval: 60 * 60_000,
});
