// @vitest-environment jsdom
import { describe, expect, it } from "vite-plus/test";
import { elementsShowing } from "./flash-texts";

function found({ html, texts }: { html: string; texts: string[] }) {
  const paper = document.createElement("div");
  paper.innerHTML = html;
  return elementsShowing({ paper, texts }).map((element) => element.id);
}

describe("elementsShowing", () => {
  it("picks the innermost element, not the wrappers around it", () => {
    const html = `<section id="s"><ul id="u"><li id="a">Built  things.</li><li id="b">Else</li></ul></section>`;
    expect(found({ html, texts: ["Built things."] })).toEqual(["a"]);
  });

  it("finds wording inside a longer line, but never a short word inside another", () => {
    const html = `<p id="line">Acme Corp, Nairobi</p><p id="goal">Good goals</p><span id="go">Go</span>`;
    expect(found({ html, texts: ["Acme Corp"] })).toEqual(["line"]);
    expect(found({ html, texts: ["Go"] })).toEqual(["go"]);
  });

  it("matches each paragraph of a longer text", () => {
    const html = `<p id="one">First part.</p><p id="two">Second part.</p>`;
    expect(found({ html, texts: ["First part.\n\nSecond part."] })).toEqual(["one", "two"]);
  });
});
