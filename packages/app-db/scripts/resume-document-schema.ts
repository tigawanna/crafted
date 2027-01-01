/**
 * Writes the JSON Schema of a printable résumé (`resumeDocumentV1Schema`) for
 * the Go server, which checks every résumé before publishing it. Zod stays the
 * one source of truth.
 *
 * Run through `pnpm --filter @repo/db db:generate:sync`.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { resumeDocumentV1Schema } from "@repo/isomorphic/resume/schema/document";

const outFile = fileURLToPath(
  new URL("../../../apps/go-api/internal/publicresumes/document-schema.json", import.meta.url),
);

const schema = z.toJSONSchema(resumeDocumentV1Schema, { io: "input", unrepresentable: "throw" });
writeFileSync(outFile, `${JSON.stringify(schema, null, 2)}\n`);
console.log(`wrote the résumé document schema to ${outFile}`);
