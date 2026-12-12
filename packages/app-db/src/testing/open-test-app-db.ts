/* In-memory AppDb for tests: a fresh database per call, nothing on disk. */
import { createMemoryAppDb } from "../memory/create-memory-app-db";

let next = 0;

/** Same shape as web's test DB (`ensureDb` / `close`), so tests read the same everywhere. */
export function openTestAppDb() {
  next += 1;
  const opened = createMemoryAppDb({ clientId: `test-${next}` });
  return {
    ensureDb: () => opened,
    close: () => {},
  };
}
