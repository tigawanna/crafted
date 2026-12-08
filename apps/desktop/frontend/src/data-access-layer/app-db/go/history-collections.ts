/* Read-only outbox / inbox collections over the Go history. Deleting from them
   (history squash) forgets those events in Go; rows never change. */
import { createCollection, type Collection } from "@tanstack/db";
import type { InboxEntry, OutboxEntry } from "event-sourced-collection";
import { toInboxEntry, toOutboxEntry } from "./history-entries";
import type { StoreClient } from "./store-client";

type HistoryEntry = { eventId: string };

function historyCollection<T extends HistoryEntry>({
  id,
  client,
  load,
}: {
  id: string;
  client: StoreClient;
  load: () => Promise<T[]>;
}): Collection<T, string> {
  const known = new Set<string>();
  return createCollection<T, string>({
    id,
    getKey: (entry) => entry.eventId,
    sync: {
      sync: ({ begin, write, commit, markReady }) => {
        let running: Promise<void> | null = null;
        async function reload() {
          const entries = await load();
          const seen = new Set<string>();
          begin();
          for (const entry of entries) {
            write({ type: known.has(entry.eventId) ? "update" : "insert", value: entry });
            known.add(entry.eventId);
            seen.add(entry.eventId);
          }
          for (const key of known) {
            if (seen.has(key)) continue;
            known.delete(key);
            write({ type: "delete", key });
          }
          commit();
        }
        function schedule() {
          running ??= reload()
            .catch((error: unknown) => console.error(`[store] history ${id}`, error))
            .finally(() => {
              running = null;
            });
        }
        reload()
          .catch((error: unknown) => console.error(`[store] history ${id}`, error))
          .finally(markReady);
        return client.onChange(schedule);
      },
    },
    onDelete: async ({ transaction }) => {
      await client.forget(transaction.mutations.map((mutation) => String(mutation.key)));
    },
  });
}

export function createHistoryCollections({ client }: { client: StoreClient }) {
  const outbox: Collection<OutboxEntry, string> = historyCollection({
    id: "outbox",
    client,
    load: async () => ((await client.history()).outbox ?? []).map(toOutboxEntry),
  });
  const inbox: Collection<InboxEntry, string> = historyCollection({
    id: "inbox",
    client,
    load: async () => ((await client.history()).inbox ?? []).map(toInboxEntry),
  });
  return { outbox, inbox };
}
