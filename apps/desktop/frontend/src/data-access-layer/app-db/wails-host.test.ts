import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { waitForWailsHost } from "./wails-host";

type TestWindow = Parameters<typeof waitForWailsHost>[0] extends infer O
  ? O extends { win?: infer W }
    ? W
    : never
  : never;

function fakeWindow(): TestWindow {
  const target = new EventTarget() as TestWindow;
  return target;
}

describe("waitForWailsHost", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("answers at once when the environment is already injected", async () => {
    const win = fakeWindow();
    win._wails = { environment: { OS: "linux" } };
    await expect(waitForWailsHost({ win })).resolves.toBe(true);
  });

  it("waits for the late injection Linux does after page load", async () => {
    vi.useFakeTimers();
    const win = fakeWindow();
    const result = waitForWailsHost({ win, timeoutMs: 2000 });
    await vi.advanceTimersByTimeAsync(300);
    win._wails = { environment: { OS: "linux" } };
    win.dispatchEvent(new Event("wails:runtime-config-ready"));
    await expect(result).resolves.toBe(true);
  });

  it("gives up in a plain browser", async () => {
    vi.useFakeTimers();
    const result = waitForWailsHost({ win: fakeWindow(), timeoutMs: 2000 });
    await vi.advanceTimersByTimeAsync(2000);
    await expect(result).resolves.toBe(false);
  });
});
