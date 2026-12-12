/// <reference types="node" />
/*
 * Writes a sync fixture built by the real TypeScript engine, for other engines'
 * interop tests (event-sourced-go reads it as testdata). Skipped unless
 * SYNC_FIXTURE_OUT names the output file:
 *
 *   SYNC_FIXTURE_OUT=/path/to/cravfted-library.json pnpm --filter @repo/app-db test export-sync-fixture
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseResumeJson } from "@repo/isomorphic/resume/schema";
import { it } from "vitest";
import { appCollectionConfigs } from "../collections/configs";
import type { AppDb } from "../collections/types";
import { createMemoryAppDb } from "../memory/create-memory-app-db";
import { sampleLibrarySeed } from "../memory/sample-library";
import { applyResumeImport, planResumeImport } from "../resume-import/plan-resume-import";

const out = process.env.SYNC_FIXTURE_OUT;
/** A real user's exported résumé, kept with the isomorphic schema tests. */
const REAL_RESUME = new URL(
  "../../../isomorphic/src/resume/schema/test-fixtures/real-resume.json",
  import.meta.url,
);

type AnyCollection = {
  insert: (row: object) => unknown;
  toArray: ReadonlyArray<object>;
};

function collection(db: AppDb, name: string): AnyCollection {
  const found: unknown = Reflect.get(db.collections, name);
  if (!found || typeof found !== "object") throw new Error(`no collection ${name}`);
  return found as AnyCollection;
}

/** Outbox rows land after the persistence hook; wait until the count settles. */
async function settledOutbox(db: AppDb) {
  let last = -1;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    const count = db.collections.outbox.toArray.length;
    if (count === last) return db.collections.outbox.toArray;
    last = count;
  }
  return db.collections.outbox.toArray;
}

/** TanStack DB adds `$collectionId`, `$key`, ... to rows it returns; they are not row data. */
function withoutVirtualProps(row: object) {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !key.startsWith("$")));
}

function firstId(db: AppDb) {
  const first = db.collections.resumeSkill.toArray[0];
  if (!first) throw new Error("no skills to rename");
  return first.id;
}

it.skipIf(!out)("exports a sync fixture from the TypeScript engine", async () => {
  const db = await createMemoryAppDb({ clientId: "ts-fixture" });

  // Every seed row is authored locally, so the outbox holds an insert per row.
  for (const [name, rows] of Object.entries(sampleLibrarySeed)) {
    for (const row of rows) collection(db, name).insert({ ...row });
  }
  await settledOutbox(db);

  // A real user's résumé, reconciled into the library by the real import planner.
  const doc = parseResumeJson(readFileSync(REAL_RESUME, "utf8"));
  const target = { resumeId: "resume-frontend", userId: "sample-user" };
  applyResumeImport(db, planResumeImport(db, target, doc));
  await settledOutbox(db);

  // Push everything first so the next edits stay separate update/delete events
  // instead of folding into the pending inserts.
  await db.setSyncEnabled(true);
  await db.sync();

  // Updates (including the nested layout object) and a delete.
  db.collections.resume.update("resume-frontend", (draft) => {
    draft.headline = "Senior frontend engineer · Ünïcode ✓";
    draft.updatedAt = Date.UTC(2026, 11, 8, 12);
  });
  db.collections.resume.update("resume-frontend", (draft) => {
    draft.layout?.contacts.reverse();
  });
  db.collections.resumeSkill.update(firstId(db), (draft) => {
    draft.name = `${draft.name} (renamed)`;
  });
  db.collections.resume.delete("resume-lead");
  const outbox = await settledOutbox(db);

  const collections: Record<string, ReadonlyArray<object>> = {};
  for (const name of Object.keys(appCollectionConfigs)) {
    const rows = collection(db, name).toArray.map(withoutVirtualProps);
    if (rows.length > 0) collections[name] = rows;
  }

  writeFileSync(
    out ?? "",
    `${JSON.stringify(
      {
        description:
          "Rows and outbox events authored by event-sourced-collection (TypeScript) for the CraVfted sample library plus a real imported résumé.",
        generatedBy: "cravfted packages/app-db/src/testing/export-sync-fixture.test.ts",
        collections,
        outbox,
      },
      null,
      2,
    )}\n`,
  );
});
