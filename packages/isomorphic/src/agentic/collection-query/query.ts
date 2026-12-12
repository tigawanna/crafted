/**
 * The declarative part of `query_collection` (plan 04-02 §2): filter, sort
 * and pick columns on rows the caller already reduced to their public
 * fields. The model writes a JSON query; no model-written code runs. Shared
 * so the web and desktop hosts answer the same query the same way.
 */
import type { CollectionOrderBy, CollectionWhere } from "../tool-schemas/assistant-data.ts";

export type Scalar = string | number | boolean | null;
export type PublicRow = Record<string, Scalar>;

/** Every field any row has. A query naming another field is a mistake worth reporting. */
function knownFields({ rows }: { rows: ReadonlyArray<PublicRow> }) {
  const fields = new Set<string>();
  for (const row of rows) for (const key of Object.keys(row)) fields.add(key);
  return fields;
}

/** Throws with the valid field names so the model can correct itself in one step. */
export function assertFields({
  collection,
  rows,
  fields,
}: {
  collection: string;
  rows: ReadonlyArray<PublicRow>;
  fields: ReadonlyArray<string>;
}) {
  if (rows.length === 0) return;
  const known = knownFields({ rows });
  const unknown = fields.filter((field) => !known.has(field));
  if (unknown.length === 0) return;
  throw new Error(
    `Unknown field ${unknown.join(", ")} on ${collection}. Fields: ${[...known].sort().join(", ")}.`,
  );
}

function matches({ row, clause }: { row: PublicRow; clause: CollectionWhere }) {
  const value = row[clause.field] ?? null;
  if (clause.op === "contains") {
    if (value === null || clause.value === null) return false;
    return String(value).toLowerCase().includes(String(clause.value).toLowerCase());
  }
  return value === clause.value;
}

export function applyWhere({
  rows,
  where,
}: {
  rows: ReadonlyArray<PublicRow>;
  where: ReadonlyArray<CollectionWhere>;
}) {
  return rows.filter((row) => where.every((clause) => matches({ row, clause })));
}

/** Nulls sort last either way; numbers numerically, everything else as text. */
function compare({ a, b }: { a: Scalar; b: Scalar }) {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

export function applyOrder({
  rows,
  orderBy,
}: {
  rows: ReadonlyArray<PublicRow>;
  orderBy: CollectionOrderBy;
}) {
  const sign = orderBy.direction === "asc" ? 1 : -1;
  return [...rows].sort((left, right) => {
    const a = left[orderBy.field] ?? null;
    const b = right[orderBy.field] ?? null;
    if (a === null || b === null) {
      if (a === b) return 0;
      return a === null ? 1 : -1;
    }
    return sign * compare({ a, b });
  });
}

export function pickFields({ row, fields }: { row: PublicRow; fields: ReadonlyArray<string> }) {
  const out: PublicRow = {};
  if ("id" in row) out.id = row.id ?? null;
  for (const field of fields) if (field in row) out[field] = row[field] ?? null;
  return out;
}
