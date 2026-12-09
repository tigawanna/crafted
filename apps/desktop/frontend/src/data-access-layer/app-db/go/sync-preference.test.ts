import { readAppSettings } from "@repo/app-db/settings/app-settings-rows";
import { describe, expect, it } from "vite-plus/test";
import { createFakeStoreClient } from "./fake-store-client";
import { openGoAppDb } from "./open-go-db";
import { setManagedSync } from "./sync-preference";

describe("desktop managed sync preference", () => {
  it("is off by default and applied to the engine on open", async () => {
    const { client, calls } = createFakeStoreClient();
    const db = await openGoAppDb({ client });
    expect(readAppSettings(db).syncEnabled).toBe(false);
    expect(calls.syncEnabled).toEqual([false]);
    expect(calls.syncs).toBe(0);
  });

  it("turning it on saves the setting, opens the engine gate and syncs", async () => {
    const { client, calls } = createFakeStoreClient();
    const db = await openGoAppDb({ client });
    await setManagedSync({ db, client, enabled: true });
    expect(readAppSettings(db).syncEnabled).toBe(true);
    expect(calls.syncEnabled.at(-1)).toBe(true);
    expect(calls.syncs).toBe(1);
  });
});
