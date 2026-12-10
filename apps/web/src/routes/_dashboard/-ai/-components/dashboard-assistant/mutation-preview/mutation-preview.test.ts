// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import type { AppDb } from "@/data-access-layer/event-sourced/collection";
import { openTestAppDb } from "@/data-access-layer/event-sourced/testing/app-test-db";
import { mutationPreview } from "./mutation-preview";

const lib = {
  userId: "u1",
  searchableText: "",
  embedding: null,
  embeddingModel: null,
  createdAt: 1,
  updatedAt: 1,
};

let handle: ReturnType<typeof openTestAppDb>;
let db: AppDb;

beforeEach(async () => {
  handle = openTestAppDb();
  db = await handle.ensureDb();
  db.collections.resumeNote.insert({
    id: "n1",
    label: "Billing",
    text: "Shipped invoices",
    sortOrder: 0,
    ...lib,
  });
});

afterEach(() => handle.close());

describe("mutationPreview", () => {
  it("compares an update with the stored row and names the row", () => {
    const preview = mutationPreview({
      db,
      args: {
        collection: "resumeNote",
        op: "update",
        id: "n1",
        values: { text: "Shipped invoices and refunds", sortOrder: 0 },
      },
    });
    expect(preview.label).toBe("Billing");
    expect(preview.rowFound).toBe(true);
    expect(preview.changes).toEqual([
      { field: "text", before: "Shipped invoices", after: "Shipped invoices and refunds" },
    ]);
    expect(preview.unchanged).toEqual(["sortOrder"]);
  });

  it("shows every field as added on insert", () => {
    const preview = mutationPreview({
      db,
      args: { collection: "resumeNote", op: "insert", values: { label: "New", text: "Body" } },
    });
    expect(preview.label).toBe("New");
    expect(preview.changes).toEqual([
      { field: "label", before: null, after: "New" },
      { field: "text", before: null, after: "Body" },
    ]);
  });

  it("shows the stored fields as removed on delete, without ids or timestamps", () => {
    const preview = mutationPreview({
      db,
      args: { collection: "resumeNote", op: "delete", id: "n1" },
    });
    expect(preview.changes.map((change) => change.field)).toEqual(["label", "text", "sortOrder"]);
    expect(preview.changes.every((change) => change.after === null)).toBe(true);
  });

  it("flags an update to a row this device does not have", () => {
    const preview = mutationPreview({
      db,
      args: { collection: "resumeNote", op: "update", id: "missing", values: { text: "x" } },
    });
    expect(preview.rowFound).toBe(false);
  });
});
