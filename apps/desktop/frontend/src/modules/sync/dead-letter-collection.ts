/* The dead-letter queue as a TanStack DB collection, for the events page.
   It is not part of AppDb (shared components never read it), so it lives here,
   created on first use. Only valid inside the Wails app (desktopDbPersists). */
import type { Collection } from "@tanstack/db";
import type { DeadLetterEntry } from "event-sourced-collection";
import { createDeadLetterCollection } from "@/data-access-layer/app-db/go/history-collections";
import { goStoreClient } from "@/data-access-layer/app-db/go/store-client";

let collection: Collection<DeadLetterEntry, string> | null = null;

export function deadLetterCollection(): Collection<DeadLetterEntry, string> {
  collection ??= createDeadLetterCollection({ client: goStoreClient });
  return collection;
}
