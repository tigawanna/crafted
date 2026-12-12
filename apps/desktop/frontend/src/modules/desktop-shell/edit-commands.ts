/* Edit menu commands (Undo, Cut, Copy, Paste, Select all).
   Opening a menu moves focus into it, so the element the user was working in
   is remembered and focused again first. Each command is offered to that
   element as its keyboard shortcut, so editors with their own history handle
   it; if nothing claims it (preventDefault), the native command runs. */
import { Clipboard } from "@wailsio/runtime";

export type EditCommand = "undo" | "redo" | "cut" | "copy" | "paste" | "selectAll";

const SHORTCUTS: Record<EditCommand, { key: string; code: string; shift?: boolean }> = {
  undo: { key: "z", code: "KeyZ" },
  redo: { key: "Z", code: "KeyZ", shift: true },
  cut: { key: "x", code: "KeyX" },
  copy: { key: "c", code: "KeyC" },
  paste: { key: "v", code: "KeyV" },
  selectAll: { key: "a", code: "KeyA" },
};

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

let lastFocused: Element | null = null;

/** Remembers focus outside the app menus; returns the cleanup. */
export function trackEditFocus({ ignoreSelector }: { ignoreSelector: string }) {
  const onFocus = (event: FocusEvent) => {
    const target = event.target;
    if (target instanceof Element && !target.closest(ignoreSelector)) lastFocused = target;
  };
  document.addEventListener("focusin", onFocus, true);
  return () => document.removeEventListener("focusin", onFocus, true);
}

function restoreFocus(): Element {
  const target = lastFocused?.isConnected ? lastFocused : (document.activeElement ?? document.body);
  if (target instanceof HTMLElement && document.activeElement !== target) {
    target.focus({ preventScroll: true });
  }
  return target;
}

async function readClipboardText(): Promise<string | null> {
  try {
    return await Clipboard.Text();
  } catch {
    // Browser preview: no Wails runtime.
  }
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

export function runEditCommand({ command }: { command: EditCommand }) {
  const target = restoreFocus();
  const shortcut = SHORTCUTS[command];
  const event = new KeyboardEvent("keydown", {
    key: shortcut.key,
    code: shortcut.code,
    ctrlKey: !isMac,
    metaKey: isMac,
    shiftKey: Boolean(shortcut.shift),
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  // dispatchEvent returns false when a handler called preventDefault().
  if (!target.dispatchEvent(event)) return;

  if (command === "paste") {
    if (document.execCommand("paste")) return;
    void readClipboardText().then((text) => {
      if (text) document.execCommand("insertText", false, text);
    });
    return;
  }
  document.execCommand(command);
}
