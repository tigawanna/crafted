import { describe, expect, it } from "vite-plus/test";
import { CHANGELOG } from "./releases";

describe("changelog", () => {
  it("has unique ids, newest first", () => {
    const ids = CHANGELOG.map((release) => release.id);
    expect(new Set(ids).size).toBe(ids.length);
    const dates = CHANGELOG.map((release) => release.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it("has no empty groups", () => {
    for (const release of CHANGELOG) {
      for (const group of release.groups) expect(group.items.length).toBeGreaterThan(0);
    }
  });
});
