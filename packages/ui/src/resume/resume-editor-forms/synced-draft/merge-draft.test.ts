import { describe, expect, it } from "vitest";
import { mergeDraft } from "./merge-draft";

const base = { role: "Engineer", company: "Acme", bullets: ["one", "two", "three"] };

describe("mergeDraft", () => {
  it("takes the saved value for a form nobody touched", () => {
    const saved = { ...base, role: "Lead", bullets: ["one", "two", "three", "four"] };
    expect(mergeDraft({ base, saved, draft: base })).toEqual({ draft: saved, conflicts: [] });
  });

  it("keeps the user's field and takes the others", () => {
    const draft = { ...base, role: "Principal" };
    const saved = { ...base, company: "Globex" };
    expect(mergeDraft({ base, saved, draft })).toEqual({
      draft: { ...base, role: "Principal", company: "Globex" },
      conflicts: [],
    });
  });

  it("reports a field both sides changed and keeps the user's", () => {
    const draft = { ...base, role: "Principal" };
    const saved = { ...base, role: "Lead" };
    expect(mergeDraft({ base, saved, draft })).toEqual({ draft, conflicts: ["role"] });
  });

  it("is not a conflict when both sides made the same change", () => {
    const draft = { ...base, role: "Lead" };
    expect(mergeDraft({ base, saved: { ...base, role: "Lead" }, draft }).conflicts).toEqual([]);
  });

  it("merges different items of one list", () => {
    const draft = { ...base, bullets: ["mine", "two", "three"] };
    const saved = { ...base, bullets: ["one", "two", "theirs"] };
    expect(mergeDraft({ base, saved, draft }).draft.bullets).toEqual(["mine", "two", "theirs"]);
  });

  it("never drops an item when the other side reordered the list", () => {
    const draft = { ...base, bullets: ["mine", "two", "three"] };
    const saved = { ...base, bullets: ["two", "one", "three"] };
    const result = mergeDraft({ base, saved, draft });
    expect(result).toEqual({ draft, conflicts: ["bullets"] });
  });

  it("keeps rows both sides added", () => {
    const draft = { ...base, bullets: ["one", "two", "three", "mine"] };
    const saved = { ...base, bullets: ["one", "edited", "three", "theirs"] };
    expect(mergeDraft({ base, saved, draft }).draft.bullets).toEqual([
      "one",
      "edited",
      "three",
      "theirs",
      "mine",
    ]);
  });

  it("treats a removed row as a conflict", () => {
    const draft = { ...base, bullets: ["mine", "two", "three"] };
    const saved = { ...base, bullets: ["one", "two"] };
    expect(mergeDraft({ base, saved, draft }).conflicts).toEqual(["bullets"]);
  });

  it("keeps the text as typed when saving only tidied it", () => {
    const rows = [
      { id: "a", value: "x@example.com " },
      { id: "", value: "" },
    ];
    const saved = { rows: [{ id: "b", value: "x@example.com" }] };
    expect(mergeDraft({ base: { rows }, saved, draft: { rows } }).draft.rows).toBe(rows);
  });
});
