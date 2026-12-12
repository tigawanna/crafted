// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { canonicalJson, proposedResumeDiff } from "./resume-json-diff";

describe("proposedResumeDiff", () => {
  it("ignores key order and shows only the changed value", () => {
    const current = JSON.stringify({ header: { name: "Ada", headline: "Engineer" }, version: 1 });
    const proposed = { version: 1, header: { headline: "Staff engineer", name: "Ada" } };

    const diff = proposedResumeDiff({ currentJson: current, proposed });

    expect(diff.added).toBe(1);
    expect(diff.removed).toBe(1);
    const changed = diff.hunks.flatMap((hunk) => hunk.lines).filter((l) => l.kind !== "context");
    expect(changed.map((line) => line.text.trim())).toEqual([
      '"headline": "Engineer",',
      '"headline": "Staff engineer",',
    ]);
  });

  it("reports no hunks when only key order differs", () => {
    const proposed = { b: [{ y: 1, x: 2 }], a: 1 };
    const diff = proposedResumeDiff({ currentJson: canonicalJson(proposed), proposed });
    expect(diff.hunks).toEqual([]);
  });
});
