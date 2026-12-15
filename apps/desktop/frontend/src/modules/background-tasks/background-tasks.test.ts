import { describe, expect, it } from "vite-plus/test";
import { backgroundTasks } from "./background-tasks";

const idle = { running: false, done: 0, total: 0, lastFullRun: 0 };

describe("backgroundTasks", () => {
  it("is empty while nothing runs", () => {
    expect(
      backgroundTasks({ progress: { phase: "ready", bytes: 0, total: 0 }, index: idle }),
    ).toEqual([]);
    expect(backgroundTasks({ progress: undefined, index: undefined })).toEqual([]);
  });

  it("names an index pass by why it runs and reports its progress", () => {
    const [task] = backgroundTasks({
      progress: undefined,
      index: { ...idle, running: true, reason: "edits", done: 3, total: 12 },
    });
    expect(task).toMatchObject({ title: "Indexing your edits", detail: "3 of 12", percent: 25 });
  });

  it("shows a download with sizes, and keeps a failed index after it", () => {
    const tasks = backgroundTasks({
      progress: {
        phase: "downloading",
        file: "gemma.litertlm",
        bytes: 50_000_000,
        total: 200_000_000,
      },
      index: { ...idle, error: "model went away" },
    });
    expect(tasks.map((task) => [task.title, task.state])).toEqual([
      ["Downloading gemma.litertlm", "running"],
      ["Indexing stopped", "failed"],
    ]);
    expect(tasks[0]).toMatchObject({ detail: "50.0 MB of 200.0 MB", percent: 25 });
  });
});
