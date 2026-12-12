/* In-memory AppDb for the tool tests: a fresh database per call, nothing on disk. */
import { createMemoryAppDb } from "@repo/app-db/memory/create-memory-app-db";

let next = 0;

/** Same shape as web's test DB, so the tool tests read the same in both places. */
export function openTestAppDb() {
  next += 1;
  const opened = createMemoryAppDb({ clientId: `tools-test-${next}` });
  return {
    ensureDb: () => opened,
    close: () => {},
  };
}
