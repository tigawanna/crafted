/* A TanStack DB collection backed by the Go store: hydrates through the generic
   query, follows store:changed, and sends each transaction as one Apply batch. */
import type { AppCollectionName, AppRow } from "@repo/app-db/collections/types";
import { withoutSyncFields } from "@repo/app-db/rows/row-helpers";
import { createCollection, type Collection } from "@tanstack/db";
import { FilterOp } from "../../../../bindings/github.com/tigawanna/locally-first/packages/event-sourced-go/models";
import { OpType } from "../../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/store/models";
import { toStoreQuery } from "./query-spec";
import type { StoreClient, StoreOp } from "./store-client";

type Writer<Row> = {
  begin: () => void;
  write: (
    message: { type: "insert" | "update"; value: Row } | { type: "delete"; key: string },
  ) => void;
  commit: () => void;
};

type GoCollectionOptions<K extends AppCollectionName> = {
  name: K;
  client: StoreClient;
  /**
   * eager (default): every row is loaded, so `.toArray` / `.get()` are complete.
   * on-demand: each live query loads only its rows from SQLite.
   */
  mode?: "eager" | "on-demand";
};

/** Every app row is keyed by a string `id`; checked at runtime so generic rows need no cast. */
function rowKey(row: object): string {
  const id: unknown = Reflect.get(row, "id");
  if (typeof id !== "string") throw new Error("store: row without a string id");
  return id;
}

/** store.ResetChange in Go: sent once per synced collection after ResetLocalData. */
const RESET_CHANGE = "reset";

export function createGoCollection<K extends AppCollectionName>({
  name,
  client,
  mode = "eager",
}: GoCollectionOptions<K>): Collection<AppRow<K>, string> {
  type Row = AppRow<K>;
  const synced = new Set<string>();
  let writer: Writer<Row> | null = null;
  let pending = new Set<string>();
  let scheduled = false;

  function applyRows({ rows, gone = [] }: { rows: Row[]; gone?: string[] }) {
    if (!writer) return;
    writer.begin();
    for (const row of rows) {
      const key = rowKey(row);
      writer.write({ type: synced.has(key) ? "update" : "insert", value: row });
      synced.add(key);
    }
    for (const key of gone) {
      if (!synced.delete(key)) continue;
      writer.write({ type: "delete", key });
    }
    writer.commit();
  }

  /** Re-reads these rows from Go in one query; keys that come back missing were deleted. */
  async function refresh(keys: string[]) {
    if (keys.length === 0) return;
    const rows = await client.query(name, {
      where: { field: "id", op: FilterOp.OpIn, value: keys },
    });
    const found = new Set(rows.map(rowKey));
    applyRows({ rows, gone: keys.filter((key) => !found.has(key)) });
  }

  function schedule(key: string) {
    pending.add(key);
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      const keys = [...pending];
      pending = new Set();
      scheduled = false;
      refresh(keys).catch((error: unknown) => console.error(`[store] refresh ${name}`, error));
    });
  }

  /** After a reset Go has no per-row changes to report: re-read the whole
      collection (on-demand ones just drop what they held). */
  async function reloadAll() {
    if (mode === "on-demand") {
      applyRows({ rows: [], gone: [...synced] });
      return;
    }
    const rows = await client.query(name);
    const found = new Set(rows.map(rowKey));
    applyRows({ rows, gone: [...synced].filter((key) => !found.has(key)) });
  }

  async function send(ops: StoreOp[]) {
    await client.apply(ops);
    await refresh(ops.map((op) => op.key));
  }

  return createCollection<Row, string>({
    id: name,
    getKey: rowKey,
    syncMode: mode,
    sync: {
      sync: ({ begin, write, commit, markReady }) => {
        writer = { begin, write, commit };
        const cleanup = client.onChange((change) => {
          if (change.collection !== name) return;
          if (change.type === RESET_CHANGE) {
            reloadAll().catch((error: unknown) => console.error(`[store] reload ${name}`, error));
            return;
          }
          schedule(String(change.key));
        });
        if (mode === "on-demand") {
          markReady();
          return {
            cleanup,
            loadSubset: async (options) => {
              applyRows({ rows: await client.query(name, toStoreQuery({ options }).query) });
            },
          };
        }
        client.query(name).then(
          (rows) => {
            applyRows({ rows });
            markReady();
          },
          (error: unknown) => {
            console.error(`[store] load ${name}`, error);
            markReady();
          },
        );
        return cleanup;
      },
    },
    onInsert: ({ transaction }) =>
      send(
        transaction.mutations.map((mutation) => ({
          type: OpType.OpInsert,
          collection: name,
          key: String(mutation.key),
          row: withoutSyncFields({ row: mutation.modified }),
        })),
      ),
    onUpdate: ({ transaction }) =>
      send(
        transaction.mutations.map((mutation) => ({
          type: OpType.OpUpdate,
          collection: name,
          key: String(mutation.key),
          row: withoutSyncFields({ row: mutation.changes }),
        })),
      ),
    onDelete: ({ transaction }) =>
      send(
        transaction.mutations.map((mutation) => ({
          type: OpType.OpDelete,
          collection: name,
          key: String(mutation.key),
        })),
      ),
  });
}
