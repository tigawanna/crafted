/* Saving a file the page made (a résumé PDF). The web keeps the browser's own
   download, which asks where to save. A host with native dialogs (the desktop
   app) registers its own saver at startup, so shared UI never imports it. */

/** "cancelled" when the user closed the dialog; otherwise where the file went (null: the browser decided). */
export type SaveFileResult = { path: string | null } | "cancelled";

export interface FileHost {
  save: (args: { blob: Blob; fileName: string }) => Promise<SaveFileResult>;
  /** Shows a saved file in the system file manager, when the host can. */
  reveal?: (args: { path: string }) => Promise<void>;
}

const browserHost: FileHost = {
  async save({ blob, fileName }) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
    return { path: null };
  },
};

let host: FileHost = browserHost;

/** Called once at startup by a host with native file dialogs. */
export function setFileHost({ fileHost }: { fileHost: FileHost }) {
  host = fileHost;
}

export function saveFile(args: { blob: Blob; fileName: string }) {
  return host.save(args);
}

/** The host's "show in folder", or undefined when it has none (the web). */
export function fileRevealer() {
  return host.reveal;
}
