/* Opens a link in the system browser. window.open does nothing useful inside
   the Wails webview, so the desktop host's Browser API is tried first. */
import { Browser } from "@wailsio/runtime";

export function openExternal({ url }: { url: string }) {
  void Browser.OpenURL(url).catch(() => {
    window.open(url, "_blank", "noopener,noreferrer");
  });
}
