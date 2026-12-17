// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AppDb } from "@repo/app-db/collections/types";
import { openTestAppDb } from "./test-app-db";
import type { DashboardToolContext } from "./tool-context";
import {
  assertMutateCollection,
  mutateCollection,
  queryCollection,
} from "./local-collection-tools";

const embeddable = { searchableText: "", embedding: null, embeddingModel: null };
const lib = { userId: "u1", ...embeddable, createdAt: 1, updatedAt: 1 };

let handle: ReturnType<typeof openTestAppDb>;
let db: AppDb;

beforeEach(async () => {
  handle = openTestAppDb();
  db = await handle.ensureDb();
});

afterEach(() => handle.close());

function context(
  pack: DashboardToolContext["getToolPack"] extends () => infer Pack ? Pack : never,
): DashboardToolContext {
  return {
    db,
    userId: "u1",
    getActiveResumeId: () => null,
    setActiveResumeId() {},
    openResume() {},
    changes: [],
    handOff() {},
    getGroupTitleIds: () => [],
    getActiveConversationId: () => "active",
    getToolPack: () => pack,
  };
}

describe("query_collection and mutate_collection", () => {
  it("cuts long text in lists and returns it whole by id or by named field", () => {
    const long = "Shipped invoices. ".repeat(40);
    db.collections.resumeNote.insert({
      id: "long",
      label: "Billing",
      text: long,
      sortOrder: 0,
      ...lib,
    });
    const list = queryCollection(context("library"), { collection: "resumeNote" });
    expect(String(list.items[0]?.text)).toMatch(/\[cut: read this row by id/);
    expect(String(list.items[0]?.text).length).toBeLessThan(long.length);
    const one = queryCollection(context("library"), { collection: "resumeNote", id: "long" });
    expect(one.items[0]?.text).toBe(long);
    const picked = queryCollection(context("library"), {
      collection: "resumeNote",
      fields: ["text"],
    });
    expect(picked.items[0]?.text).toBe(long);
  });

  it("pages keyword matches and reads one row by id", () => {
    db.collections.resumeNote.insert({
      id: "n1",
      label: "Billing",
      text: "Shipped invoices",
      sortOrder: 0,
      ...lib,
      updatedAt: 2,
    });
    db.collections.resumeNote.insert({
      id: "n2",
      label: "Other",
      text: "Unrelated",
      sortOrder: 1,
      ...lib,
      updatedAt: 1,
    });

    const page = queryCollection(context("library"), {
      collection: "resumeNote",
      keyword: "billing",
      limit: 1,
      offset: 0,
    });
    expect(page.total).toBe(1);
    expect(page.items[0]?.id).toBe("n1");
    expect(page.items[0]).not.toHaveProperty("userId");
    expect(Object.keys(page.items[0] ?? {}).filter((key) => key.startsWith("$"))).toEqual([]);

    const one = queryCollection(context("library"), { collection: "resumeNote", id: "n2" });
    expect(one.items[0]?.label).toBe("Other");
    expect(() =>
      queryCollection(context("library"), { collection: "resumeNote", id: "missing" }),
    ).toThrow(/missing/);
  });

  it("filters with where, sorts with orderBy and picks fields", () => {
    for (const [id, label, sortOrder] of [
      ["n1", "Billing", 2],
      ["n2", "billing old", 0],
      ["n3", "Other", 1],
    ] as const) {
      db.collections.resumeNote.insert({ id, label, text: "", sortOrder, ...lib });
    }

    const page = queryCollection(context("library"), {
      collection: "resumeNote",
      where: [{ field: "label", op: "contains", value: "billing" }],
      orderBy: { field: "sortOrder", direction: "asc" },
      fields: ["label"],
    });
    expect(page.total).toBe(2);
    expect(page.items).toEqual([
      { id: "n2", label: "billing old" },
      { id: "n1", label: "Billing" },
    ]);
    // Hidden fields cannot be filtered on: they are not part of the row the model sees.
    expect(() =>
      queryCollection(context("library"), {
        collection: "resumeNote",
        where: [{ field: "userId", value: "u1" }],
      }),
    ).toThrow(/Unknown field userId on resumeNote\. Fields: .*label/);
  });

  it("patches one field and leaves the rest", () => {
    db.collections.resumeNote.insert({
      id: "n1",
      label: "Billing",
      text: "Shipped invoices",
      sortOrder: 0,
      ...lib,
    });
    mutateCollection(context("library"), {
      collection: "resumeNote",
      op: "update",
      id: "n1",
      values: { label: "Invoices" },
    });
    const row = db.collections.resumeNote.get("n1");
    expect(row?.label).toBe("Invoices");
    expect(row?.text).toBe("Shipped invoices");
  });

  it("rejects résumé documents, settings, and experience bullets", () => {
    expect(() => assertMutateCollection("resume")).toThrow(/cannot change/);
    expect(() => assertMutateCollection("settings")).toThrow(/cannot change/);
    expect(() => assertMutateCollection("resumeExperienceBullet")).toThrow(/cannot change/);
  });

  it("refuses an unknown field", () => {
    db.collections.resumeNote.insert({
      id: "n1",
      label: "Billing",
      text: "Shipped invoices",
      sortOrder: 0,
      ...lib,
    });
    expect(() =>
      mutateCollection(context("library"), {
        collection: "resumeNote",
        op: "update",
        id: "n1",
        values: { userId: "someone-else" },
      }),
    ).toThrow(/Unknown field/);
  });

  it("deletes an experience together with its bullets", () => {
    db.collections.resumeExperience.insert({
      id: "exp1",
      company: "Acme",
      role: "Engineer",
      startDate: "2020",
      endDate: "2022",
      location: "",
      sortOrder: 0,
      ...lib,
    });
    db.collections.resumeExperienceBullet.insert({
      id: "b1",
      experienceId: "exp1",
      text: "Shipped billing",
      sortOrder: 0,
      ...lib,
    });
    mutateCollection(context("library"), {
      collection: "resumeExperience",
      op: "delete",
      id: "exp1",
    });
    expect(db.collections.resumeExperience.get("exp1")).toBeUndefined();
    expect(db.collections.resumeExperienceBullet.get("b1")).toBeUndefined();
  });

  it("does not write on a read-only page", () => {
    expect(() =>
      mutateCollection(context("none"), {
        collection: "resumeNote",
        op: "insert",
        values: { label: "A", text: "B" },
      }),
    ).toThrow(/does not allow/);
  });
});
