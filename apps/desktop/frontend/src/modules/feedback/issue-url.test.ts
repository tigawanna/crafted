import { describe, expect, it } from "vite-plus/test";
import { buildIssueUrl } from "./issue-url";

function parse(url: string) {
  return new URL(url).searchParams;
}

describe("buildIssueUrl", () => {
  it("prefills title, body and label", () => {
    const params = parse(
      buildIssueUrl({
        draft: { kind: "bug", title: " Tabs vanish ", details: "Steps here", systemInfo: [] },
      }),
    );
    expect(params.get("title")).toBe("Tabs vanish");
    expect(params.get("labels")).toBe("bug");
    expect(params.get("body")).toContain("Steps here");
    expect(params.get("body")).not.toContain("**System**");
  });

  it("falls back to the kind's label and adds system info", () => {
    const params = parse(
      buildIssueUrl({
        draft: { kind: "idea", title: "", details: "", systemInfo: ["Platform: linux"] },
      }),
    );
    expect(params.get("title")).toBe("Idea or request");
    expect(params.get("labels")).toBe("enhancement");
    expect(params.get("body")).toContain("- Platform: linux");
  });
});
