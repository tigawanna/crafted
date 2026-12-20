/**
 * Writes the JSON Schema of every app collection's Zod row schema, plus the
 * collection list and résumé constants Go needs, for the desktop MCP server. Go validates every
 * row an agent writes against these before it reaches the event log, so the
 * Zod schemas stay the one source of truth.
 *
 * Run through `pnpm --filter @repo/app-db generate:row-schemas` (also part of
 * `task generate:schema` in apps/desktop).
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { emptyResumeLayout } from "@repo/isomorphic/resume/layout/schema";
import { TEMPLATE_IDS } from "@repo/isomorphic/resume/schema/constants";
import { appCollectionConfigs } from "../src/collections/configs.ts";
import { appCollectionSchemas } from "../src/collections/schemas.ts";

const outFile = fileURLToPath(
  new URL("../../../apps/desktop/internal/store/tables/row-schemas.json", import.meta.url),
);

const collections: Record<string, unknown> = {};
for (const [name, schema] of Object.entries(appCollectionSchemas)) {
  // "input": fields with a .default() are optional, as when the page inserts.
  // "throw": a Zod feature JSON Schema can't express fails the run.
  collections[name] = z.toJSONSchema(schema, { io: "input", unrepresentable: "throw" });
}

// The page opens the store with these flags; Go opens it the same way.
const localOnly = Object.entries(appCollectionConfigs)
  .filter(([, config]) => "localOnly" in config && config.localOnly === true)
  .map(([id]) => id)
  .sort();

const out = {
  collections,
  localOnly,
  emptyResumeLayout: emptyResumeLayout(),
  templateIds: TEMPLATE_IDS,
};
writeFileSync(outFile, `${JSON.stringify(out, null, 2)}\n`);
console.log(`wrote ${Object.keys(collections).length} row schemas to ${outFile}`);
