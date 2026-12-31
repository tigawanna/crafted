import { MutationObserver } from "@tanstack/react-query";
import { expect, it } from "vite-plus/test";
import { getTanstackQueryContext } from "@repo/libs/tanstack/query/query-provider";

it("marks the queries in meta.invalidates as out of date on the app's client", async () => {
  const { queryClient } = getTanstackQueryContext();
  queryClient.setQueryData(["admin", "table"], 1);
  queryClient.setQueryData(["wallet"], 1);
  await new MutationObserver(queryClient, {
    mutationFn: async () => "done",
    meta: { invalidates: [["admin"]] },
  }).mutate();
  expect(queryClient.getQueryState(["admin", "table"])?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(["wallet"])?.isInvalidated).toBe(false);
});
