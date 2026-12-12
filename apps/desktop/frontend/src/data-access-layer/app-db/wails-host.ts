/* Is this page running inside the Wails app? The Go host injects
   window._wails.environment, but on Linux only once the page has finished
   loading (WindowLoadFinished), which can be after React mounts. Checking it
   synchronously races that injection and can wrongly decide "plain browser".
   So wait for Wails' own ready event, and give up after a short timeout. */

type WailsWindow = Window & { _wails?: { environment?: { OS?: string } } };

const HOST_OS = new Set(["linux", "darwin", "windows"]);
const READY_EVENT = "wails:runtime-config-ready";

function hostOs(win: WailsWindow): boolean {
  return HOST_OS.has(win._wails?.environment?.OS ?? "");
}

/**
 * Resolves true once the Wails desktop environment is present, or false after
 * `timeoutMs` without it (frontend dev in a plain browser).
 */
export function waitForWailsHost({
  timeoutMs = 2000,
  win = window as WailsWindow,
}: { timeoutMs?: number; win?: WailsWindow } = {}): Promise<boolean> {
  if (hostOs(win)) return Promise.resolve(true);
  return new Promise((resolve) => {
    const finish = () => {
      win.removeEventListener(READY_EVENT, finish);
      clearTimeout(timer);
      clearInterval(poll);
      resolve(hostOs(win));
    };
    const timer = setTimeout(finish, timeoutMs);
    // Belt and braces: the event fires once, and a listener added after it
    // would miss it, so also poll for the injected environment.
    const poll = setInterval(() => {
      if (hostOs(win)) finish();
    }, 50);
    win.addEventListener(READY_EVENT, finish);
  });
}
