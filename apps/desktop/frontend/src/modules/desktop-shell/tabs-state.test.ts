import { describe, expect, it } from "vite-plus/test";
import {
  closeAllTabs,
  closeOtherTabs,
  closeTab,
  closeTabsToRight,
  cycleTab,
  emptyTabsState,
  moveTab,
  openPath,
  popClosed,
  tabKey,
  togglePin,
  type TabsState,
} from "./tabs-state";
import { parseTabsState } from "./tabs-store";

function open({ paths }: { paths: string[] }): TabsState {
  return paths.reduce((state, path) => openPath({ state, path }), emptyTabsState);
}

const paths = (state: TabsState) => state.tabs.map((tab) => tab.path);
const activePath = (state: TabsState) => state.tabs.find((tab) => tab.id === state.activeId)?.path;
const idOf = (state: TabsState, path: string) =>
  state.tabs.find((tab) => tab.path === path)?.id ?? "";

describe("desktop tabs", () => {
  it("keys tabs by pathname, ignoring search and a trailing slash", () => {
    expect(tabKey({ path: "/resumes/r1?tab=ai" })).toBe("/resumes/r1");
    expect(tabKey({ path: "/jobs/" })).toBe("/jobs");
    expect(tabKey({ path: "/" })).toBe("/");
  });

  it("activates an existing tab instead of opening a duplicate", () => {
    let state = open({ paths: ["/", "/resumes/r1", "/jobs"] });
    state = openPath({ state, path: "/resumes/r1?tab=ai" });
    expect(state.tabs).toHaveLength(3);
    expect(activePath(state)).toBe("/resumes/r1?tab=ai");
  });

  it("keeps several records of one kind open side by side", () => {
    const state = open({ paths: ["/resumes/r1", "/resumes/r2"] });
    expect(paths(state)).toEqual(["/resumes/r1", "/resumes/r2"]);
  });

  it("opens new tabs right after the active one", () => {
    let state = open({ paths: ["/", "/jobs", "/notes"] });
    state = openPath({ state, path: "/jobs" });
    state = openPath({ state, path: "/talks" });
    expect(paths(state)).toEqual(["/", "/jobs", "/talks", "/notes"]);
  });

  it("shows the right neighbour when the active tab closes, else the left", () => {
    let state = open({ paths: ["/a", "/b", "/c"] });
    state = openPath({ state, path: "/b" });
    expect(activePath(closeTab({ state, id: idOf(state, "/b") }))).toBe("/c");
    state = openPath({ state, path: "/c" });
    expect(activePath(closeTab({ state, id: idOf(state, "/c") }))).toBe("/b");
  });

  it("pins to the front; pinned tabs survive close others and close all", () => {
    let state = open({ paths: ["/a", "/b", "/c", "/d"] });
    state = togglePin({ state, id: idOf(state, "/c") });
    expect(paths(state)).toEqual(["/c", "/a", "/b", "/d"]);
    const others = closeOtherTabs({ state, id: idOf(state, "/b") });
    expect(paths(others)).toEqual(["/c", "/b"]);
    expect(activePath(others)).toBe("/b");
    expect(paths(closeAllTabs({ state }))).toEqual(["/c"]);
  });

  it("never opens a new tab in front of pinned tabs", () => {
    let state = open({ paths: ["/a", "/b"] });
    state = togglePin({ state, id: idOf(state, "/b") });
    state = openPath({ state, path: "/a" });
    state = openPath({ state, path: "/z" });
    expect(paths(state)).toEqual(["/b", "/a", "/z"]);
  });

  it("closes unpinned tabs to the right", () => {
    const state = open({ paths: ["/a", "/b", "/c", "/d"] });
    expect(paths(closeTabsToRight({ state, id: idOf(state, "/b") }))).toEqual(["/a", "/b"]);
  });

  it("reorders within the tab's own group", () => {
    let state = open({ paths: ["/a", "/b", "/c"] });
    state = togglePin({ state, id: idOf(state, "/a") });
    expect(paths(moveTab({ state, id: idOf(state, "/c"), toIndex: 0 }))).toEqual([
      "/a",
      "/c",
      "/b",
    ]);
    expect(paths(moveTab({ state, id: idOf(state, "/a"), toIndex: 2 }))).toEqual([
      "/a",
      "/b",
      "/c",
    ]);
  });

  it("cycles through tabs with wrap-around", () => {
    const state = open({ paths: ["/a", "/b", "/c"] });
    expect(cycleTab({ state, offset: 1 })?.path).toBe("/a");
    expect(cycleTab({ state, offset: -1 })?.path).toBe("/b");
  });

  it("reopens the most recently closed tab that is not already open", () => {
    let state = open({ paths: ["/a", "/b", "/c"] });
    state = closeTab({ state, id: idOf(state, "/b") });
    state = closeTab({ state, id: idOf(state, "/c") });
    state = openPath({ state, path: "/c" });
    const first = popClosed({ state });
    expect(first.path).toBe("/b");
    expect(popClosed({ state: first.state }).path).toBeNull();
  });

  it("parses stored tabs defensively", () => {
    expect(parseTabsState({ raw: "not json" })).toEqual(emptyTabsState);
    const parsed = parseTabsState({
      raw: JSON.stringify({
        tabs: [
          { id: "1", path: "/a", pinned: false },
          { id: "2", path: "/a?x=1", pinned: false },
          { id: "3", path: "/b", pinned: true },
          { id: "4", path: "relative", pinned: false },
          { nope: true },
        ],
        activeId: "missing",
        closed: ["/c", 4],
      }),
    });
    expect(parsed.tabs.map((tab) => tab.id)).toEqual(["3", "1"]);
    expect(parsed.activeId).toBe("3");
    expect(parsed.closed).toEqual(["/c"]);
  });
});
