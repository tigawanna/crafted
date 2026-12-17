import type { PageToolPack } from "@repo/isomorphic/agentic/definitions/page-tool-pack";
import { toolsForPack } from "@repo/isomorphic/agentic/page-assistant-packs";
import { settingsToolAvailable } from "./provider.ts";

/**
 * The page's pack minus the Settings tools this host cannot run (the web has
 * no local sync, embeddings or appearance store), so the model never sees a
 * tool that would only answer "not here".
 */
export function hostToolsForPack({ pack }: { pack: PageToolPack }) {
  return toolsForPack(pack).filter((tool) => settingsToolAvailable({ name: tool.name }));
}
