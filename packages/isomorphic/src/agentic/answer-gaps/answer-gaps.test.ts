import { describe, expect, it } from "vitest";
import { fillAnswerGap, parseAnswerGaps } from "./answer-gaps";

describe("parseAnswerGaps", () => {
  it("lists gaps in order with their hints and offsets", () => {
    const answer = "I led [[your part]] and cut latency by [[ the numbers ]].";
    expect(parseAnswerGaps({ answer })).toEqual([
      { index: 0, text: "[[your part]]", hint: "your part", start: 6 },
      { index: 1, text: "[[ the numbers ]]", hint: "the numbers", start: 39 },
    ]);
  });

  it("returns nothing when the answer has no gaps", () => {
    expect(parseAnswerGaps({ answer: "All filled in [x] [y]." })).toEqual([]);
  });

  it("keeps an empty gap", () => {
    expect(parseAnswerGaps({ answer: "a [[]] b" })).toMatchObject([{ hint: "", text: "[[]]" }]);
  });
});

describe("fillAnswerGap", () => {
  it("replaces only the gap at the given position", () => {
    const answer = "Did [[what]] for [[who]].";
    expect(fillAnswerGap({ answer, index: 1, value: "Acme" })).toBe("Did [[what]] for Acme.");
  });

  it("fills two identical gaps one at a time", () => {
    const answer = "[[x]] then [[x]]";
    const second = fillAnswerGap({ answer, index: 1, value: "B" });
    expect(second).toBe("[[x]] then B");
    expect(fillAnswerGap({ answer: second, index: 0, value: "A" })).toBe("A then B");
  });

  it("leaves the answer alone when the position is out of range", () => {
    expect(fillAnswerGap({ answer: "no gaps", index: 0, value: "x" })).toBe("no gaps");
  });
});
