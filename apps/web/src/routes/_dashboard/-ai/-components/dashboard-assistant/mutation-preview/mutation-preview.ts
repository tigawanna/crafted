/**
 * What a `mutate_collection` call would change, field by field, so the
 * approval card can show a diff instead of a row id.
 */
import type { AppDb } from "@/data-access-layer/event-sourced/collection";
import {
  collectionRows,
  idOf,
  publicFields,
  rowLabel,
} from "@/routes/_dashboard/-ai/-utils/local-collection-tools";

type Scalar = string | number | boolean | null;
type ArgValue = Scalar | string[];

export type FieldChange = {
  field: string;
  /** `null` when the field had no value before (insert, or a blank field). */
  before: string | null;
  /** `null` when the field goes away (delete). */
  after: string | null;
};

export type MutationPreview = {
  /** Human name of the row, such as the question or the company. */
  label: string;
  /** False when an update or delete names a row this device doesn't have. */
  rowFound: boolean;
  changes: FieldChange[];
  /** Fields the call sends with the value they already have. */
  unchanged: string[];
};

const SKIPPED = new Set(["id", "createdAt", "updatedAt"]);

function asText(value: ArgValue | undefined): string | null {
  if (value === undefined || value === null) return null;
  if (Array.isArray(value)) return value.join(", ");
  const text = String(value);
  return text === "" ? null : text;
}

export function mutationPreview({
  db,
  args,
}: {
  db: AppDb;
  args: {
    collection: string;
    op: "insert" | "update" | "delete";
    id?: string;
    values?: Record<string, ArgValue>;
  };
}): MutationPreview {
  const row = args.id
    ? collectionRows(db, args.collection).find((candidate) => idOf(candidate) === args.id)
    : undefined;
  const current = row ? publicFields(row) : {};
  const values = args.values ?? {};

  if (args.op === "delete") {
    const changes = Object.entries(current)
      .filter(([field, value]) => !SKIPPED.has(field) && asText(value) !== null)
      .map(([field, value]) => ({ field, before: asText(value), after: null }));
    return {
      label: row ? rowLabel({ row, collection: args.collection }) : (args.id ?? ""),
      rowFound: Boolean(row),
      changes,
      unchanged: [],
    };
  }

  const changes: FieldChange[] = [];
  const unchanged: string[] = [];
  for (const [field, value] of Object.entries(values)) {
    const before = args.op === "update" ? asText(current[field]) : null;
    const after = asText(value);
    if (before === after) unchanged.push(field);
    else changes.push({ field, before, after });
  }
  const label =
    rowLabel({ row: row && args.op === "update" ? row : values, collection: args.collection }) ||
    args.collection;
  return { label, rowFound: args.op === "insert" || Boolean(row), changes, unchanged };
}
