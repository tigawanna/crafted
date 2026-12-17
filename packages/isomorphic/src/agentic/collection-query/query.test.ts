import { describe, expect, it } from "vitest";
import {
  applyOrder,
  applyWhere,
  assertFields,
  capLongText,
  CUT_MARKER,
  pickFields,
  type PublicRow,
} from "./query.ts";

const rows: PublicRow[] = [
  { id: "a", company: "Acme", status: "applied", payRate: 50, notes: null },
  { id: "b", company: "Beta Labs", status: "saved", payRate: 70, notes: "remote" },
  { id: "c", company: "acme east", status: "applied", payRate: null, notes: "Remote ok" },
];

describe("applyWhere", () => {
  it("ANDs exact and case-insensitive contains clauses", () => {
    const found = applyWhere({
      rows,
      where: [
        { field: "status", value: "applied" },
        { field: "company", op: "contains", value: "ACME" },
      ],
    });
    expect(found.map((row) => row.id)).toEqual(["a", "c"]);
    expect(
      applyWhere({ rows, where: [{ field: "notes", op: "contains", value: "remote" }] }).map(
        (row) => row.id,
      ),
    ).toEqual(["b", "c"]);
    expect(applyWhere({ rows, where: [{ field: "notes", value: null }] })).toHaveLength(1);
  });
});

describe("applyOrder", () => {
  it("sorts numbers numerically and keeps nulls last both ways", () => {
    const desc = applyOrder({ rows, orderBy: { field: "payRate" } });
    expect(desc.map((row) => row.id)).toEqual(["b", "a", "c"]);
    const asc = applyOrder({ rows, orderBy: { field: "payRate", direction: "asc" } });
    expect(asc.map((row) => row.id)).toEqual(["a", "b", "c"]);
  });
});

describe("pickFields", () => {
  it("always keeps id", () => {
    expect(pickFields({ row: rows[1] ?? {}, fields: ["company"] })).toEqual({
      id: "b",
      company: "Beta Labs",
    });
  });
});

describe("assertFields", () => {
  it("names the valid fields when one is unknown", () => {
    expect(() => assertFields({ collection: "job", rows, fields: ["salary"] })).toThrow(
      /Unknown field salary on job\. Fields: company, id, notes, payRate, status\./,
    );
    expect(() => assertFields({ collection: "job", rows: [], fields: ["salary"] })).not.toThrow();
  });
});

describe("capLongText", () => {
  it("cuts long strings with a marker and leaves the rest alone", () => {
    const row = capLongText({
      row: { id: "a", description: "x".repeat(500), payRate: 50 },
      cap: 10,
    });
    expect(row.description).toBe(`${"x".repeat(10)}${CUT_MARKER}`);
    expect(row.id).toBe("a");
    expect(row.payRate).toBe(50);
  });
});
