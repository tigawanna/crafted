/* One place for the desktop install commands, shared by the hero, the
   #desktop section and the final call to action. */
import { AppConfig } from "@/utils/system";

export const DESKTOP_REPO = AppConfig.links.github;
const RAW = "https://raw.githubusercontent.com/tigawanna/crafted/main/scripts";

export const INSTALL_COMMANDS = {
  unix: { platform: "Linux · macOS", command: `curl -fsSL ${RAW}/install.sh | sh` },
  windows: { platform: "Windows · PowerShell", command: `irm ${RAW}/install.ps1 | iex` },
} as const;

/** The command for the visitor's own OS; Linux/macOS when it can't tell. */
export function installCommandForThisDevice() {
  const windows = typeof navigator !== "undefined" && /windows/i.test(navigator.userAgent);
  return windows ? INSTALL_COMMANDS.windows : INSTALL_COMMANDS.unix;
}
