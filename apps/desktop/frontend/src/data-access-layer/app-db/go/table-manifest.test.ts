/* Guards the desktop's typed tables (apps/desktop/internal/store/tables/manifest.json,
   generated from packages/db) against drift from the app's row contracts. */
import { appCollectionSchemas } from "@repo/app-db/collections/schemas";
import { describe, expect, it } from "vite-plus/test";
import tableManifest from "../../../../../internal/store/tables/manifest.json";

type ManifestTable = { columns: { field: string }[]; derived: string[] };

const manifest: Record<string, ManifestTable | undefined> = tableManifest;

/** Collections the Go store keeps in a JSON table on purpose: no Drizzle table. */
const jsonFallback = new Set(["settings"]);

describe("desktop table manifest", () => {
  it("has a typed table for every collection except the JSON fallbacks", () => {
    const missing = Object.keys(appCollectionSchemas).filter(
      (id) => !jsonFallback.has(id) && !manifest[id],
    );
    expect(missing).toEqual([]);
  });

  it("stores every field of each row contract", () => {
    const unmapped: string[] = [];
    for (const [id, schema] of Object.entries(appCollectionSchemas)) {
      const table = manifest[id];
      if (!table) continue;
      const known = new Set([...table.columns.map((column) => column.field), ...table.derived]);
      for (const field of Object.keys(schema.shape)) {
        if (!known.has(field)) unmapped.push(`${id}.${field}`);
      }
    }
    // A field listed here would make every desktop write of it fail: add the
    // column in packages/db, then run `task generate:schema` in apps/desktop.
    expect(unmapped).toEqual([]);
  });
});
