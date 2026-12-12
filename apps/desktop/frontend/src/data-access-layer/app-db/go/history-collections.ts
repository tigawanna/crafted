/* Read-only outbox / inbox / dead-letter collections over the Go event log.
   They reload on store:changed (a row was written) and store:status (sync moved
   an event: pushed, failed, dead-lettered). Deleting from outbox / inbox
   (history squash) forgets those events in Go; deleting a dead letter discards
   it. Rows never change. */
import { createCollection, type Collection } from "@tanstack/db";
import type { DeadLetterEntry, InboxEntry, OutboxEntry } from "event-sourced-collection";
import { toDeadLetterEntry, toInboxEntry, toOutboxEntry } from "./history-entries";
import type { StoreClient } from "./store-client";

type HistoryEntry = { eventId: string };

function historyCollection<T extends HistoryEntry>({
  id,
  client,
  load,
  remove,
}: {
  id: string;
  client: StoreClient;
  load: () => Promise<T[]>;
  remove: (eventIds: string[]) => Promise<unknown>;
}): Collection<T, string> {
  const known = new Set<string>();
  // Set once sync starts; onDelete awaits it so the deleted rows are gone from
  // the synced state before the optimistic delete is dropped.
  let refresh: () => Promise<void> = async () => {};
  return createCollection<T, string>({
    id,
    getKey: (entry) => entry.eventId,
    sync: {
      sync: ({ begin, write, commit, markReady }) => {
        let running: Promise<void> | null = null;
        let queued: Promise<void> | null = null;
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
        /** One reload at a time. A reload in flight may have read before this
            event, so events that land mid-reload share one follow-up reload;
            the returned promise settles once a reload has seen the event. */
        function schedule(): Promise<void> {
          if (!running) {
            running = reload()
              .catch((error: unknown) => console.error(`[store] history ${id}`, error))
              .finally(() => {
                running = null;
              });
            return running;
          }
          queued ??= running.then(() => {
            queued = null;
            return schedule();
          });
          return queued;
        }
        refresh = schedule;
        void schedule().finally(markReady);
        const offChange = client.onChange(() => void schedule());
        const offStatus = client.onStatus(() => void schedule());
        return () => {
          offChange();
          offStatus();
        };
      },
    },
    onDelete: async ({ transaction }) => {
      await remove(transaction.mutations.map((mutation) => String(mutation.key)));
      await refresh();
    },
  });
}

export function createHistoryCollections({ client }: { client: StoreClient }) {
  const outbox: Collection<OutboxEntry, string> = historyCollection({
    id: "outbox",
    client,
    load: async () => ((await client.history()).outbox ?? []).map(toOutboxEntry),
    remove: (eventIds) => client.forget(eventIds),
  });
  const inbox: Collection<InboxEntry, string> = historyCollection({
    id: "inbox",
    client,
    load: async () => ((await client.history()).inbox ?? []).map(toInboxEntry),
    remove: (eventIds) => client.forget(eventIds),
  });
  return { outbox, inbox };
}

/** Dead-lettered events. Not part of AppDb: only the desktop events page reads it. */
export function createDeadLetterCollection({
  client,
}: {
  client: StoreClient;
}): Collection<DeadLetterEntry, string> {
  return historyCollection({
    id: "deadletter",
    client,
    load: async () => (await client.deadLetters()).map(toDeadLetterEntry),
    remove: (eventIds) => Promise.all(eventIds.map((eventId) => client.discardDeadLetter(eventId))),
  });
}
