/**
 * Writes the desktop table manifest: for each collection, its SQL table and
 * how every payload field maps to a column. The Go store embeds this file next
 * to the migrations; SQL alone can't say that `startDate` lives in
 * `start_date` or that an integer column holds a boolean.
 *
 * Run through `pnpm --filter @repo/db db:generate:desktop`.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getTableColumns, getTableName, is } from "drizzle-orm";
import { SQLiteTable, type SQLiteColumn } from "drizzle-orm/sqlite-core";
import * as desktopTables from "../../src/sqlite/desktop.ts";

type ColumnKind = "text" | "integer" | "boolean" | "json" | "blob";

type ManifestColumn = { field: string; column: string; kind: ColumnKind };

/** `derived`: payload fields the row store accepts and drops (see derivedFields). */
type ManifestTable = { table: string; key: string; columns: ManifestColumn[]; derived: string[] };

/**
 * Embeddings are derived on each device and stored outside the synced row
 * (`store_embeddings` in the Go store), so the row store never writes them.
 */
const derivedFields = new Set(["embedding"]);

const outFile = fileURLToPath(
  new URL("../../../../apps/desktop/store/tables/manifest.json", import.meta.url),
);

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

function describeTable({ table }: { table: SQLiteTable }): ManifestTable {
  const columns: ManifestColumn[] = [];
  const derived: string[] = [];
  let key = "";
  for (const [field, column] of Object.entries(getTableColumns(table))) {
    if (column.primary) key = column.name;
    if (derivedFields.has(field)) {
      derived.push(field);
      continue;
    }
    columns.push({ field, column: column.name, kind: columnKind({ column }) });
  }
  if (!key) throw new Error(`desktop table ${getTableName(table)} has no single primary key`);
  return { table: getTableName(table), key, columns, derived };
}

const manifest: Record<string, ManifestTable> = {};
for (const [collection, table] of Object.entries(desktopTables)) {
  if (is(table, SQLiteTable)) manifest[collection] = describeTable({ table });
}

writeFileSync(outFile, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`wrote ${Object.keys(manifest).length} tables to ${outFile}`);
