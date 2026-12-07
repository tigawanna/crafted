/* Collection configs (keys and indexes) shared by every host's data layer. */
import { libraryCollectionConfigs } from "./library-configs";
import type { AppCollectionDefs } from "./types";
import { workspaceCollectionConfigs } from "./workspace-configs";

/**
 * Keys and indexes for every app collection. Storage (OPFS, Go SQLite,
 * memory) is chosen by the host; this shape is the same everywhere.
 */
export const appCollectionConfigs: AppCollectionDefs = {
  ...libraryCollectionConfigs,
  ...workspaceCollectionConfigs,
};
