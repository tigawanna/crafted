/* Saves page-made files through the Go files service (internal/files): the
   native Save dialog, opening in the folder of the last save. Importing this
   module registers it, so main.tsx imports it once. */
import { setFileHost } from "@/components/files/save-file";
import * as Files from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/files/service";

/** Wails passes arguments as JSON, so the bytes travel as base64. */
async function toBase64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

setFileHost({
  fileHost: {
    async save({ blob, fileName }) {
      const path = await Files.SaveFile(fileName, await toBase64(blob));
      return path === "" ? "cancelled" : { path };
    },
    reveal: ({ path }) => Files.RevealFile(path),
  },
});
