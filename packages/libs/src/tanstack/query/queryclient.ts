import { queryKeyPrefixes } from "@repo/isomorphic/query/query-keys";
import { MutationCache, QueryClient } from "@tanstack/react-query";

type QueryKey = [(typeof queryKeyPrefixes)[keyof typeof queryKeyPrefixes], ...(readonly unknown[])];

interface MyMeta extends Record<string, unknown> {
  invalidates?: [QueryKey[0], ...(readonly unknown[])][];
}

declare module "@tanstack/react-query" {
  interface Register {
    queryKey: QueryKey;
    mutationKey: QueryKey;
    mutationMeta: MyMeta;
  }
}

/**
 * The query client with this repo's rule built in: after a mutation succeeds,
 * the keys in its `meta.invalidates` are refetched. A plain `new QueryClient()`
 * ignores that field, so a list would keep showing what it held before.
 *
 * The app has one, from `getTanstackQueryContext`; do not create a second.
 */
export function createQueryClient() {
  return new QueryClient({
    mutationCache: new MutationCache({
      onSuccess: (_data, _variables, _onMutateResult, mutation, { client }) => {
        const invalidates = mutation.meta?.invalidates;
        if (!Array.isArray(invalidates)) return;
        for (const queryKey of invalidates) void client.invalidateQueries({ queryKey });
      },
    }),
  });
}
