import type { ResumeLayout } from "@repo/isomorphic/resume/layout";
import { describe, expect, it } from "vite-plus/test";
import { isShowing, pageForWrites } from "./target";

function layout(projects: string[]): ResumeLayout {
  return {
    sections: [],
    experiences: [],
    skillGroups: [],
    education: [],
    projects,
    talks: [],
    contacts: [],
    links: [],
    summaries: [],
    notes: [],
    certifications: [],
    volunteers: [],
    languages: [],
  };
}

const resumes = [
  { id: "old", layout: layout(["p1"]), updatedAt: 1 },
  { id: "new", layout: layout(["p1"]), updatedAt: 2 },
  { id: "bare", layout: null, updatedAt: 3 },
];
const edit = (collection: string, key: string, type = "update") => ({ type, collection, key });

describe("pageForWrites", () => {
  it("opens the preview of a résumé that was edited", () => {
    const writes = [edit("resumeSummary", "s1", "insert"), edit("resume", "old")];
    expect(pageForWrites({ writes, resumes, current: "/", previous: null })).toBe(
      "/resumes/old?tab=preview",
    );
  });

  it("goes to the list when the résumé was deleted", () => {
    const writes = [edit("resume", "old", "delete")];
    expect(pageForWrites({ writes, resumes, current: "/", previous: null })).toBe("/resumes");
  });

  it("shows a library row on the résumé on screen, then the last followed, then the newest", () => {
    const writes = [edit("resumeProject", "p1")];
    const page = (current: string, previous: string | null) =>
      pageForWrites({ writes, resumes, current, previous });
    expect(page("/resumes/old?tab=edit", "/resumes/new?tab=preview")).toContain("/old?");
    expect(page("/jobs", "/resumes/old?tab=preview")).toContain("/old?");
    expect(page("/jobs", null)).toContain("/new?");
  });

  it("falls back to the row's own page or its list", () => {
    const page = (collection: string, type?: string) =>
      pageForWrites({
        writes: [edit(collection, "x", type)],
        resumes,
        current: "/",
        previous: null,
      });
    expect(page("job")).toBe("/jobs/x");
    expect(page("job", "delete")).toBe("/jobs");
    expect(page("resumeProject")).toBe("/resume-projects");
    expect(page("settings")).toBeNull();
  });
});

describe("isShowing", () => {
  it("needs a tab with a preview on a résumé, and only the path elsewhere", () => {
    const target = "/resumes/a?tab=preview";
    expect(isShowing({ target, current: "/resumes/a?tab=preview" })).toBe(true);
    expect(isShowing({ target, current: "/resumes/a/?tab=ai" })).toBe(true);
    expect(isShowing({ target, current: "/resumes/a?tab=edit" })).toBe(false);
    expect(isShowing({ target, current: "/resumes/b?tab=preview" })).toBe(false);
    expect(isShowing({ target: "/jobs/x", current: "/jobs/x?from=list#top" })).toBe(true);
  });
});
