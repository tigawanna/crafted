/* Timestamps, ids, and shared base fields for new library rows. */
import { uuidv7 } from "uuidv7";

export function nowMs() {
  return Date.now();
}

export function newId() {
  return uuidv7();
}

/** Shared fields for embeddable library rows. */
export function libraryRowBase(userId: string | undefined | null) {
  const ts = nowMs();
  return {
    id: newId(),
    userId: userId ?? null,
    sortOrder: 0,
    searchableText: "",
    embedding: null as number[] | null,
    embeddingModel: null as string | null,
    createdAt: ts,
    updatedAt: ts,
  };
}

/**
 * A plain copy of a row read from a collection. TanStack DB adds `$synced`,
 * `$origin`, `$key` and `$collectionId` to the rows it returns; they are not
 * columns, so writing them back fails on desktop and pollutes the event log.
 */
export function withoutSyncFields<Row extends object>({ row }: { row: Row }): Row {
  const copy = { ...row };
  for (const key of Object.keys(copy)) {
    if (key.startsWith("$")) Reflect.deleteProperty(copy, key);
  }
  return copy;
}

export function touchUpdatedAt() {
  return nowMs();
}

export function joinSearchable(...parts: Array<string | null | undefined>) {
  return parts
    .map((p) => (p ?? "").trim())
    .filter(Boolean)
    .join(" ");
}
