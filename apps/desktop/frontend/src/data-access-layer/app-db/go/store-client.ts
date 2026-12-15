/* Typed client over the Go store bindings. Rows come back typed by collection
   (from the @repo/app-db Zod schemas) and are validated with them, so there
   are no Go structs to keep in step with the frontend. */
import { appCollectionSchemas } from "@repo/app-db/collections/schemas";
import type { AppCollectionName, AppRow } from "@repo/app-db/collections/types";
import { Events } from "@wailsio/runtime";
import type { z } from "zod";
import { StoreChanged, StoreStatus } from "../../../../bindings/events";
import type {
  Change,
  DeadLetterEntry,
  Filter,
  ForgetResult,
  Query,
  SyncStatus,
} from "../../../../bindings/github.com/tigawanna/locally-first/packages/event-sourced-go/models";
import type {
  CollectionSpec,
  History,
  Op,
  ResetResult,
  SwitchResult,
  SyncSchedule,
  SyncSummary,
  SyncTargetInfo,
  SyncTargetInput,
} from "../../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/store/models";
import * as Store from "../../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/store/service";

export type StoreQuery = Query;
export type StoreFilter = Filter;
export type StoreChange = Change;
export type StoreOp = Op;
export type StoreSyncStatus = SyncStatus;
export type StoreSyncSummary = SyncSummary;
export type StoreDeadLetter = DeadLetterEntry;

/** What the bridge needs from the Go store; tests pass a fake. */
export type StoreClient = {
  open: (specs: CollectionSpec[]) => Promise<void>;
  query: <K extends AppCollectionName>(collection: K, query?: StoreQuery) => Promise<AppRow<K>[]>;
  count: (collection: AppCollectionName, where?: StoreFilter | null) => Promise<number>;
  get: <K extends AppCollectionName>(collection: K, key: string) => Promise<AppRow<K> | null>;
  apply: (ops: StoreOp[]) => Promise<void>;
  history: () => Promise<History>;
  forget: (eventIds: string[]) => Promise<ForgetResult>;
  setSyncEnabled: (enabled: boolean) => Promise<void>;
  syncNow: () => Promise<SyncSummary>;
  status: () => Promise<SyncStatus>;
  deadLetters: () => Promise<DeadLetterEntry[]>;
  /** Returns how many left the dead letter. No id: every entry. */
  retryDeadLetter: (eventId?: string) => Promise<number>;
  discardDeadLetter: (eventId?: string) => Promise<number>;
  /** Drops unpushed outbox events; rows keep their changes. No ids: all of them. */
  discardPending: (eventIds?: string[]) => Promise<number>;
  /** Wipes synced rows and every queue without authoring events. */
  resetLocalData: () => Promise<ResetResult>;
  syncTarget: () => Promise<SyncTargetInfo>;
  /** url "" returns to the official server. keepToken reuses the saved token;
      forwardAuth sends the Cravfted sign-in instead of the token. */
  setSyncTarget: (target: SyncTargetInput) => Promise<SwitchResult>;
  /** Slot length and jitter of background sync, and whether it will run. */
  syncSchedule: () => Promise<SyncSchedule>;
  onChange: (listener: (change: StoreChange) => void) => () => void;
  /** Sync state moved without a row changing (push confirmed, event failed). */
  onStatus: (listener: (status: SyncStatus) => void) => () => void;
};

/** Mapped type: indexing with a generic K keeps the row type tied to K. */
const schemas: { [K in AppCollectionName]: z.ZodType<AppRow<K>> } = appCollectionSchemas;

function parseRow<K extends AppCollectionName>(collection: K, row: unknown): AppRow<K> {
  const schema: z.ZodType<AppRow<K>> = schemas[collection];
  return schema.parse(row);
}

/** The real client: calls the bound Go service. */
export const goStoreClient: StoreClient = {
  open: (specs) => Store.Open(specs),
  async query(collection, query = {}) {
    const rows = (await Store.Query(collection, query)) ?? [];
    return rows.map((row) => parseRow(collection, row));
  },
  count: (collection, where = null) => Store.Count(collection, where),
  async get(collection, key) {
    const row = await Store.Get(collection, key);
    return row ? parseRow(collection, row) : null;
  },
  apply: (ops) => Store.Apply(ops),
  history: () => Store.History(),
  forget: (eventIds) => Store.Forget(eventIds),
  setSyncEnabled: (enabled) => Store.SetSyncEnabled(enabled),
  syncNow: () => Store.SyncNow(),
  status: () => Store.Status(),
  deadLetters: async () => (await Store.DeadLetters()) ?? [],
  retryDeadLetter: (eventId = "") => Store.RetryDeadLetter(eventId),
  discardDeadLetter: (eventId = "") => Store.DiscardDeadLetter(eventId),
  discardPending: (eventIds = []) => Store.DiscardPending(eventIds),
  resetLocalData: () => Store.ResetLocalData(),
  syncTarget: () => Store.SyncTarget(),
  setSyncTarget: (target) => Store.SetSyncTarget(target),
  syncSchedule: () => Store.SyncSchedule(),
  onChange(listener) {
    return Events.On(StoreChanged, (event: { data: Change }) => listener(event.data));
  },
  onStatus(listener) {
    return Events.On(StoreStatus, (event: { data: SyncStatus }) => listener(event.data));
  },
};
