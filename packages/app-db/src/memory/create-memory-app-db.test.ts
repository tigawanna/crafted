import { describe, expect, it } from "vitest";
import { createMemoryAppDb } from "./create-memory-app-db";
import { sampleLibrarySeed } from "./sample-library";

describe("createMemoryAppDb", () => {
  it("opens empty with every app collection", async () => {
    const db = await createMemoryAppDb();
    expect(db.collections.resume.size).toBe(0);
    expect(db.collections.resumeNote.size).toBe(0);
  });

  it("loads seed rows as synced server rows", async () => {
    const db = await createMemoryAppDb({ seed: sampleLibrarySeed });
    expect(db.collections.resume.size).toBe(sampleLibrarySeed.resume.length);
    expect(db.collections.resume.get("resume-frontend")?.fullName).toBe("Amina Otieno");
    expect(db.collections.outbox.toArray.filter((row) => !row.sync)).toHaveLength(0);
  });

  it("accepts local writes and records them in the outbox", async () => {
    const db = await createMemoryAppDb({ seed: sampleLibrarySeed });
    const now = Date.now();
    await db.collections.resumeNote.insert({
      id: "note-new",
      userId: "sample-user",
      label: "New",
      text: "Hello",
      sortOrder: 1,
      searchableText: "",
      createdAt: now,
      updatedAt: now,
    }).isPersisted.promise;
    db.collections.resumeNote.update("note-cover", (draft) => {
      draft.label = "Edited";
    });
    expect(db.collections.resumeNote.get("note-new")?.text).toBe("Hello");
    expect(db.collections.resumeNote.get("note-cover")?.label).toBe("Edited");
    expect(db.collections.outbox.size).toBeGreaterThanOrEqual(1);
  });

  it("keeps separate instances isolated", async () => {
    const first = await createMemoryAppDb({ seed: sampleLibrarySeed, clientId: "a" });
    const second = await createMemoryAppDb({ clientId: "b" });
    expect(first.collections.resume.size).toBe(3);
    expect(second.collections.resume.size).toBe(0);
  });
});
