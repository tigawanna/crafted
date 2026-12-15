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
import { describeDesktopTables, type ColumnKind } from "./columns.ts";

type ManifestColumn = { field: string; column: string; kind: ColumnKind };

type ManifestTable = { table: string; key: string; columns: ManifestColumn[]; derived: string[] };

const outFile = fileURLToPath(
  new URL("../../../../apps/desktop/internal/store/tables/manifest.json", import.meta.url),
);

const manifest: Record<string, ManifestTable> = {};
for (const { collection, table, key, columns, derived } of describeDesktopTables()) {
  manifest[collection] = {
    table,
    key,
    columns: columns.map(({ field, column, kind }) => ({ field, column, kind })),
    derived,
  };
}

writeFileSync(outFile, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`wrote ${Object.keys(manifest).length} tables to ${outFile}`);
