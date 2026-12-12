import { describe, expect, it } from "vite-plus/test";
import { describeSyncError } from "./sync-error-copy";

describe("describeSyncError", () => {
  it("names an unreachable server instead of showing the dial error", () => {
    const copy = describeSyncError({
      message:
        'Post "http://localhost:5040/api/sync/events": dial tcp 127.0.0.1:5040: connect: connection refused',
    });
    expect(copy.title).toBe("Can't reach the sync server");
  });

  it("asks for sign-in on auth failures", () => {
    expect(describeSyncError({ message: "sync push: 401 Unauthorized" }).title).toBe(
      "Sign in again to sync",
    );
  });

  it("falls back to a generic title", () => {
    expect(describeSyncError({ message: "sync push: 500 boom" }).title).toBe("Sync failed");
  });
});
