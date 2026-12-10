/**
 * What the desktop generators share: the tables to describe and how a Drizzle
 * column maps to a storage kind. `manifest.ts` writes the field → column map;
 * `go-structs.ts` writes Go row structs from the same description.
 */
import { getTableColumns, getTableName, is } from "drizzle-orm";
import { SQLiteTable, type SQLiteColumn } from "drizzle-orm/sqlite-core";
import * as desktopTables from "../../src/sqlite/desktop.ts";

export type ColumnKind = "text" | "integer" | "boolean" | "json" | "blob";

export type DesktopColumn = {
  field: string;
  column: string;
  kind: ColumnKind;
  notNull: boolean;
  /** Drizzle `timestamp_ms`: stored as Unix milliseconds. */
  timestamp: boolean;
};

export type DesktopTable = {
  collection: string;
  table: string;
  /** SQL name of the single primary key column. */
  key: string;
  columns: DesktopColumn[];
  /** Payload fields the row store accepts and drops (see derivedFields). */
  derived: string[];
};

/**
 * Embeddings are derived on each device and stored outside the synced row
 * (`store_embeddings` in the Go store), so the row store never writes them.
 */
const derivedFields = new Set(["embedding"]);

function columnKind({ column }: { column: SQLiteColumn }): ColumnKind {
  switch (column.dataType) {
    case "boolean":
      return "boolean";
    case "json":
      return "json";
    case "buffer":
      return "blob";
    case "number":
    case "date":
      return "integer";
    default:
      return "text";
  }
}

function describeTable({
  collection,
  table,
}: {
  collection: string;
  table: SQLiteTable;
}): DesktopTable {
  const columns: DesktopColumn[] = [];
  const derived: string[] = [];
  let key = "";
  for (const [field, column] of Object.entries(getTableColumns(table))) {
    if (column.primary) key = column.name;
    if (derivedFields.has(field)) {
      derived.push(field);
      continue;
    }
    columns.push({
      field,
      column: column.name,
      kind: columnKind({ column }),
      notNull: column.notNull,
      timestamp: column.dataType === "date",
    });
  }
  if (!key) throw new Error(`desktop table ${getTableName(table)} has no single primary key`);
  return { collection, table: getTableName(table), key, columns, derived };
}

/** Every desktop table, keyed by collection id, in export order. */
export function describeDesktopTables(): DesktopTable[] {
  const described: DesktopTable[] = [];
  for (const [collection, table] of Object.entries(desktopTables)) {
    if (is(table, SQLiteTable)) described.push(describeTable({ collection, table }));
  }
  return described;
}
