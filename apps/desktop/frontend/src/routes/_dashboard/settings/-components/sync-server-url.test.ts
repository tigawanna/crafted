import { describe, expect, it } from "vite-plus/test";
import { syncServerUrlError } from "./sync-server-url";

describe("syncServerUrlError", () => {
  it("accepts https anywhere and http on localhost", () => {
    expect(
      syncServerUrlError({ value: "https://sync.example.com/api/sync/events" }),
    ).toBeUndefined();
    expect(syncServerUrlError({ value: "http://localhost:5040/api/sync/events" })).toBeUndefined();
  });

  it("refuses plain http to another machine and non-URLs", () => {
    expect(syncServerUrlError({ value: "http://sync.example.com/api/sync/events" })).toBe(
      "Use https (http only for localhost)",
    );
    expect(syncServerUrlError({ value: "not a url" })).toBeDefined();
  });
});
