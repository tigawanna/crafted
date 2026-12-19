/* Typed client over the Go releases bindings (internal/releases): the running
   version, the newest release, and the five before this one. */
import * as Releases from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/releases/releasesservice";

export type {
  Release,
  VersionInfo,
} from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/releases/models";

export const releasesClient = {
  info: async () => {
    const info = await Releases.Info();
    return { ...info, previous: info.previous ?? [] };
  },
  refresh: async () => {
    const info = await Releases.Refresh();
    return { ...info, previous: info.previous ?? [] };
  },
  /** Opens the built-in updater window (release builds only). */
  installUpdate: () => Releases.InstallUpdate(),
  /** Saves one version's build in Downloads; resolves to its path. */
  downloadVersion: ({ version }: { version: string }) => Releases.DownloadVersion(version),
  revealDownload: ({ path }: { path: string }) => Releases.RevealDownload(path),
};
