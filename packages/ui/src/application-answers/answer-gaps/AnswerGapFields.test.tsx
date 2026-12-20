// @vitest-environment node
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnswerGapFields } from "./AnswerGapFields";

const noop = () => {};

describe("AnswerGapFields", () => {
  it("renders nothing when the answer has no gaps", () => {
    expect(renderToString(<AnswerGapFields answer="All done." onFill={noop} />)).toBe("");
  });

  it("lists one row per gap, in order, with its hint", () => {
    const html = renderToString(
      <AnswerGapFields answer="Did [[what you built]] for [[the client]]." onFill={noop} />,
    );
    expect(html.match(/data-test="application-answer-gap"/g)).toHaveLength(2);
    expect(html.indexOf("what you built")).toBeLessThan(html.indexOf("the client"));
  });

  it("keeps a row for each of two identical gaps", () => {
    const html = renderToString(<AnswerGapFields answer="[[x]] and [[x]]" onFill={noop} />);
    expect(html.match(/data-test="application-answer-gap-input"/g)).toHaveLength(2);
  });
});
