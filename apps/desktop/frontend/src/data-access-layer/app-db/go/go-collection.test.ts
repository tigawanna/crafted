import { and, createLiveQueryCollection, eq, gt, lower } from "@tanstack/db";
import { describe, expect, it } from "vite-plus/test";
import { createFakeStoreClient } from "./fake-store-client";
import { createGoCollection } from "./go-collection";
import { createHistoryCollections } from "./history-collections";

const skills = [
  { id: "s1", name: "Go", sortOrder: 0 },
  { id: "s2", name: "TypeScript", sortOrder: 1 },
  { id: "s3", name: "Go", sortOrder: 2 },
];

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("Go-backed collection", () => {
  it("hydrates every row through one unfiltered query", async () => {
    const { client, calls } = createFakeStoreClient({ seed: { resumeSkill: skills } });
    const collection = createGoCollection({ name: "resumeSkill", client });
    await collection.preload();
    expect(collection.toArray.map((row) => row.id).sort()).toEqual(["s1", "s2", "s3"]);
    expect(calls.queries).toEqual([{ collection: "resumeSkill", query: {} }]);
  });

  it("sends inserts and updates as one Apply per transaction, updates as patches", async () => {
    const { client, calls } = createFakeStoreClient({ seed: { resumeSkill: skills } });
    const collection = createGoCollection({ name: "resumeSkill", client });
    await collection.preload();

    await collection.insert({ id: "s4", name: "React", sortOrder: 3 } as never).isPersisted.promise;
    expect(calls.applied.at(-1)).toEqual([
      {
        type: "insert",
        collection: "resumeSkill",
        key: "s4",
        row: { id: "s4", name: "React", sortOrder: 3 },
      },
    ]);
    expect(collection.get("s4")).toMatchObject({ name: "React" });

    await collection.update("s2", (draft) => {
      Reflect.set(draft, "name", "TS");
    }).isPersisted.promise;
    expect(calls.applied.at(-1)).toEqual([
      { type: "update", collection: "resumeSkill", key: "s2", row: { name: "TS" } },
    ]);
    expect(collection.get("s2")).toMatchObject({ name: "TS", sortOrder: 1 });
  });

  it("never sends TanStack DB's own row fields to Go, which has no such columns", async () => {
    const { client, calls } = createFakeStoreClient({ seed: { resumeSkill: skills } });
    const collection = createGoCollection({ name: "resumeSkill", client });
    await collection.preload();
    const source = collection.get("s1");
    if (!source) throw new Error("s1 missing");
    expect(Object.keys(source)).toContain("$synced");

    await collection.insert({ ...source, id: "s5" }).isPersisted.promise;

    expect(calls.applied.at(-1)?.[0]?.row).toEqual({ id: "s5", name: "Go", sortOrder: 0 });
  });

  it("follows store:changed for rows written and deleted elsewhere", async () => {
    const { client, remoteWrite } = createFakeStoreClient({ seed: { resumeSkill: skills } });
    const collection = createGoCollection({ name: "resumeSkill", client });
    await collection.preload();

    remoteWrite({ collection: "resumeSkill", row: { id: "s9", name: "Rust", sortOrder: 9 } });
    remoteWrite({ collection: "resumeSkill", row: { id: "s1" }, remove: true });
    await tick();
    await tick();
    expect(collection.get("s9")).toMatchObject({ name: "Rust" });
    expect(collection.has("s1")).toBe(false);
  });

  it("on-demand: a live query's filter, order and limit reach Go as a query spec", async () => {
    const { client, calls } = createFakeStoreClient({ seed: { resumeSkill: skills } });
    const collection = createGoCollection({ name: "resumeSkill", client, mode: "on-demand" });
    const live = createLiveQueryCollection((q) =>
      q
        .from({ row: collection })
        .where(({ row }) => and(eq(row.name, "Go"), gt(row.sortOrder, 0)))
        .orderBy(({ row }) => row.sortOrder, "desc")
        .limit(2),
    );
    await live.preload();
    const spec = calls.queries.at(-1)?.query;
    expect(spec?.where).toEqual({
      and: [
        { field: "name", op: "eq", value: "Go" },
        { field: "sortOrder", op: "gt", value: 0 },
      ],
    });
    expect(spec?.orderBy?.[0]).toMatchObject({ field: "sortOrder", desc: true });
    expect(spec?.limit).toBe(2);
    expect(live.toArray.map((row) => row.id)).toEqual(["s3"]);
  });

  it("on-demand: untranslatable filters widen to an unfiltered, unlimited read", async () => {
    const { client, calls } = createFakeStoreClient({ seed: { resumeSkill: skills } });
    const collection = createGoCollection({ name: "resumeSkill", client, mode: "on-demand" });
    const live = createLiveQueryCollection((q) =>
      q
        .from({ row: collection })
        .where(({ row }) => eq(lower(row.name), "go"))
        .orderBy(({ row }) => row.sortOrder)
        .limit(1),
    );
    await live.preload();
    const spec = calls.queries.at(-1)?.query;
    expect(spec?.where ?? null).toBeNull();
    expect(spec?.limit).toBeUndefined();
    expect(live.toArray.map((row) => row.id)).toEqual(["s1"]);
  });
});

describe("history collections", () => {
  it("deleting history entries forgets them in Go", async () => {
    const { client, calls } = createFakeStoreClient();
    client.history = async () =>
      ({
        outbox: [
          {
            eventId: "e1",
            collectionId: "resume",
            type: "insert",
            key: "r1",
            payload: { id: "r1" },
            previous: null,
            txId: "t1",
            clientId: "c1",
            schemaVersion: 1,
            baseVersion: null,
            timestamp: 1,
            localSeq: 1,
            globalSeq: 10,
            sync: true,
            syncStatus: "synced",
            attemptCount: 0,
            lastAttemptAt: null,
            nextAttemptAt: null,
            lastError: null,
            lastErrorCode: null,
            retryable: null,
          },
        ],
        inbox: [],
      }) as never;
    const { outbox } = createHistoryCollections({ client });
    await outbox.preload();
    expect(outbox.get("e1")).toMatchObject({ collectionId: "resume", sync: true, globalSeq: 10 });
    await outbox.delete("e1").isPersisted.promise;
    expect(calls.forgotten).toEqual([["e1"]]);
  });
});
