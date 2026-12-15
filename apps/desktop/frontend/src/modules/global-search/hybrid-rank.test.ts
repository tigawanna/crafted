import { describe, expect, it } from "vite-plus/test";
import { fuseHits, type PaletteHit } from "./hybrid-rank";

function hit(id: string): PaletteHit {
  return { id, collection: id.split(":")[0] ?? "", group: "", title: id, source: "words" };
}

describe("fuseHits", () => {
  it("keeps the keyword order until the semantic answer arrives", () => {
    const keyword = [hit("job:1"), hit("job:2")];
    expect(fuseHits({ keyword, semantic: undefined }).map((h) => h.id)).toEqual(["job:1", "job:2"]);
  });

  it("puts a row both searches found first and marks it", () => {
    const fused = fuseHits({
      keyword: [hit("job:1"), hit("job:2")],
      semantic: [hit("note:9"), hit("job:2")],
    });
    expect(fused[0]).toMatchObject({ id: "job:2", source: "both" });
    expect(fused.map((h) => h.id).sort()).toEqual(["job:1", "job:2", "note:9"]);
  });

  it("shows meaning-only hits for a natural-language query no word matches", () => {
    const fused = fuseHits({ keyword: [], semantic: [hit("project:3"), hit("job:4")] });
    expect(fused.map((h) => [h.id, h.source])).toEqual([
      ["project:3", "meaning"],
      ["job:4", "meaning"],
    ]);
  });
});
