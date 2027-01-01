/**
 * Writes made-up event logs with the plan this package makes for each, for the
 * Go port to compare itself against (`apps/go-api/internal/compaction`). Both must
 * choose the same events to delete.
 *
 * Run: `pnpm --filter @repo/event-log exec tsx scripts/plan-fixtures.ts`
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { planSquash, type SquashableEvent } from "@repo/isomorphic/sync/squash-plan";
import { safeCheckpoint, unanchoredRowKeys } from "../src/compaction/checkpoint.ts";

const CASES = 150;
const BEFORE = 1_000;

/** A small seeded generator (mulberry32), so every run writes the same file. */
function random({ seed }: { seed: number }) {
  let state = seed;
  return (below: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return Math.floor((((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296) * below);
  };
}

function makeCase({ seed }: { seed: number }) {
  const next = random({ seed });
  const events: SquashableEvent[] = [];
  let order = next(5);
  for (let count = next(25); count > 0; count -= 1) {
    order += 1 + next(3);
    const kind = next(10);
    let type: SquashableEvent["type"] = "update";
    if (kind < 2) type = "insert";
    if (kind === 2) type = "delete";
    events.push({
      collectionId: next(12) === 0 ? "__meta" : `c${next(2)}`,
      key: `k${next(4)}`,
      type,
      order,
      // Around the cutoff, and not always in log order: clocks differ.
      at: BEFORE - 700 + order * 15 + next(200) - 100,
      snapshot: type !== "delete" && next(3) > 0,
      pinned: false,
    });
  }
  for (const event of events) event.pinned = event.collectionId.startsWith("__");
  const current = next(4);
  const plan = planSquash(events, { before: BEFORE });
  return {
    current,
    events: events.map((event) => ({
      seq: event.order,
      collectionId: event.collectionId,
      key: event.key,
      type: event.type,
      at: event.at,
      snapshot: event.snapshot,
    })),
    remove: plan.remove.map((event) => event.order),
    reasons: plan.reasons,
    through: safeCheckpoint({ events, before: BEFORE, current }),
    unanchored: unanchoredRowKeys(events).map((row) => row.firstOrder),
  };
}

const outFile = fileURLToPath(
  new URL("../../../apps/go-api/internal/compaction/testdata/plans.json", import.meta.url),
);
const cases = Array.from({ length: CASES }, (_, index) => makeCase({ seed: index + 1 }));
writeFileSync(outFile, JSON.stringify({ before: BEFORE, cases }));
const removed = cases.reduce((total, one) => total + one.remove.length, 0);
console.log(`wrote ${cases.length} logs, ${removed} events to delete, to ${outFile}`);
