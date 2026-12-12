import { describe, expect, it } from "vite-plus/test";
import { createFakeStoreClient } from "./fake-store-client";
import { createGoCollection } from "./go-collection";
import { createDeadLetterCollection, createHistoryCollections } from "./history-collections";
import { MutationType } from "../../../../bindings/github.com/tigawanna/locally-first/packages/event-sourced-go/models";
import type { StoreDeadLetter } from "./store-client";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function rejected({ eventId }: { eventId: string }): StoreDeadLetter {
  return {
    eventId,
    direction: "outbound",
    reason: "rejected",
    message: "name is too long",
    code: "VALIDATION",
    attemptCount: 1,
    failedAt: 2,
    collectionId: "resumeSkill",
    type: MutationType.MutationInsert,
    key: "s1",
    payload: { id: "s1" },
    previous: null,
    txId: "t1",
    clientId: "c1",
    schemaVersion: 1,
    baseVersion: null,
    timestamp: 1,
    localSeq: 1,
    globalSeq: null,
  };
}

describe("dead-letter collection", () => {
  it("maps Go entries and keeps the server's reason", async () => {
    const { client } = createFakeStoreClient({ deadLetters: [rejected({ eventId: "e1" })] });
    const deadletter = createDeadLetterCollection({ client });
    await deadletter.preload();
    expect(deadletter.get("e1")).toMatchObject({
      reason: "rejected",
      message: "name is too long",
      code: "VALIDATION",
      direction: "outbound",
    });
  });

  it("deleting an entry discards it in Go and drops it from the list", async () => {
    const { client, calls } = createFakeStoreClient({
      deadLetters: [rejected({ eventId: "e1" }), rejected({ eventId: "e2" })],
    });
    const deadletter = createDeadLetterCollection({ client });
    await deadletter.preload();
    await deadletter.delete("e1").isPersisted.promise;
    expect(calls.discarded).toEqual(["e1"]);
    expect(deadletter.toArray.map((entry) => entry.eventId)).toEqual(["e2"]);
  });
});

describe("history refresh", () => {
  it("reloads on store:status, which fires when sync moves an event without a row change", async () => {
    const { client, emitStatus } = createFakeStoreClient();
    let synced = false;
    let loads = 0;
    client.history = async () => {
      loads += 1;
      return {
        outbox: [
          {
            eventId: "e1",
            collectionId: "resume",
            type: MutationType.MutationInsert,
            key: "r1",
            payload: { id: "r1" },
            previous: null,
            txId: "t1",
            clientId: "c1",
            schemaVersion: 1,
            baseVersion: null,
            timestamp: 1,
            localSeq: 1,
            globalSeq: synced ? 10 : null,
            sync: synced,
            syncStatus: synced ? "synced" : "pending",
            attemptCount: 0,
            lastAttemptAt: null,
            nextAttemptAt: null,
            lastError: null,
            lastErrorCode: null,
            retryable: null,
            compaction: false,
            compactedAt: 0,
          },
        ],
        inbox: [],
      };
    };
    const { outbox } = createHistoryCollections({ client });
    await outbox.preload();
    expect(outbox.get("e1")?.sync).toBe(false);

    synced = true; // the push landed
    emitStatus();
    // Two events during one reload share a single follow-up reload.
    emitStatus();
    for (let i = 0; i < 5; i += 1) await tick();
    expect(outbox.get("e1")).toMatchObject({ sync: true, globalSeq: 10 });
    expect(loads).toBe(3);
  });
});

describe("reset local data", () => {
  it("empties Go-backed collections through the reset notice, with no delete ops sent", async () => {
    const { client, calls } = createFakeStoreClient({
      seed: { resumeSkill: [{ id: "s1", name: "Go", sortOrder: 0 }] },
    });
    const skills = createGoCollection({ name: "resumeSkill", client });
    await skills.preload();
    expect(skills.size).toBe(1);

    await client.resetLocalData();
    for (let i = 0; i < 5; i += 1) await tick();
    expect(skills.size).toBe(0);
    expect(calls.applied).toEqual([]); // no per-row deletes went through Apply
  });
});
