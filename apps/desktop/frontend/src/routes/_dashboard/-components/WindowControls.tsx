/* Minimise, maximise/restore and close for the app window. GNOME's default
   title bar only shows close, so the app offers all three; macOS keeps its own
   traffic lights and renders nothing here. */
import { cn } from "@/lib/utils";
import { System, Window } from "@wailsio/runtime";
import { Copy, Minus, Square, X } from "lucide-react";
import { useEffect, useState } from "react";

function useIsMaximised() {
  const [maximised, setMaximised] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      Window.IsMaximised()
        .then((value) => active && setMaximised(value))
        .catch(() => {});
    };
    refresh();
    window.addEventListener("resize", refresh);
    return () => {
      active = false;
      window.removeEventListener("resize", refresh);
    };
  }, []);
  return maximised;
}

const BUTTON =
  "flex size-8 items-center justify-center rounded-md text-base-content/70 transition-colors hover:bg-base-200 hover:text-base-content";

export function WindowControls({ className }: { className?: string }) {
  const maximised = useIsMaximised();
  if (System.IsMac()) return null;

  return (
    <div className={cn("flex items-center gap-0.5", className)} data-test="window-controls">
      <button
        type="button"
        className={BUTTON}
        onClick={() => void Window.Minimise().catch(() => {})}
        aria-label="Minimise window"
        title="Minimise"
        data-test="window-minimise"
      >
        <Minus className="size-4" aria-hidden />
      </button>
      <button
        type="button"
        className={BUTTON}
        onClick={() => void Window.ToggleMaximise().catch(() => {})}
        aria-label={maximised ? "Restore window" : "Maximise window"}
        title={maximised ? "Restore" : "Maximise"}
        data-test="window-maximise"
      >
        {maximised ? (
          <Copy className="size-3.5" aria-hidden />
        ) : (
          <Square className="size-3.5" aria-hidden />
        )}
      </button>
      <button
        type="button"
        className={cn(BUTTON, "hover:bg-error hover:text-error-content")}
        onClick={() => void Window.Close().catch(() => {})}
        aria-label="Close window"
        title="Close"
        data-test="window-close"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
