import { describe, expect, it } from "vitest";
import { createMemoryAppDb } from "../memory/create-memory-app-db";
import { sampleLibrarySeed } from "../memory/sample-library";
import { buildLocalBackup, parseLocalBackupJson, restoreLocalBackup } from "./local-backup";

const tick = () => new Promise((resolve) => setTimeout(resolve, 50));

describe("local backup", () => {
  it("round-trips the library into an empty database, then skips what exists", async () => {
    const source = await createMemoryAppDb({ seed: sampleLibrarySeed, clientId: "source" });
    const backup = parseLocalBackupJson(JSON.stringify(buildLocalBackup(source)));
    const rowCount = Object.values(backup.collections).reduce((sum, rows) => sum + rows.length, 0);
    expect(rowCount).toBeGreaterThan(0);

    const target = await createMemoryAppDb({ clientId: "target" });
    const first = restoreLocalBackup(target, backup);
    expect(first).toEqual({ applied: rowCount, skipped: 0, failed: 0 });
    await tick();
    for (const [name, rows] of Object.entries(sampleLibrarySeed)) {
      const restored = Reflect.get(target.collections, name) as { get: (id: string) => unknown };
      for (const row of rows) expect(restored.get(row.id)).toMatchObject(row);
    }

    const again = restoreLocalBackup(target, backup);
    expect(again).toEqual({ applied: 0, skipped: rowCount, failed: 0 });
  });

  it("rejects files that are not backups", () => {
    expect(() => parseLocalBackupJson(JSON.stringify({ hello: "world" }))).toThrow();
  });
});
