import { describe, expect, it } from "vitest";
import { createMemoryAppDb } from "../memory/create-memory-app-db";
import { sampleLibrarySeed } from "../memory/sample-library";
import { clearLocalData, countLocalData } from "./clear-local-data";

describe("clear local data", () => {
  it("drops every library row without authoring a single event", async () => {
    const db = await createMemoryAppDb({ seed: sampleLibrarySeed, clientId: "clear" });
    const before = countLocalData(db);
    expect(before).toBeGreaterThan(0);

    const stats = await clearLocalData(db);
    expect(stats.removed).toBe(before);
    expect(countLocalData(db)).toBe(0);
    // The old reset deleted row by row, queueing one delete per row for the
    // account. A reset must not leave any event behind to push.
    expect(db.collections.outbox.toArray.filter((event) => event.type === "delete")).toEqual([]);
    expect(db.collections.outbox.size).toBe(0);
    expect(db.collections.inbox.size).toBe(0);
  });

  it("does nothing on an empty library", async () => {
    const db = await createMemoryAppDb({ clientId: "empty" });
    expect(await clearLocalData(db)).toEqual({ removed: 0, discardedPending: 0 });
  });
});
