/* One place for the ways to install the desktop app, shared by the hero, the
   #desktop section and the final call to action. */
import { AppConfig } from "@/utils/system";

export const DESKTOP_REPO = AppConfig.links.github;
const RAW = "https://raw.githubusercontent.com/tigawanna/crafted/main/scripts";

export const INSTALL_COMMANDS = {
  unix: { platform: "Linux · macOS", command: `curl -fsSL ${RAW}/install.sh | sh` },
  windows: { platform: "Windows · PowerShell", command: `irm ${RAW}/install.ps1 | iex` },
} as const;

export const INSTALLER_REPO = "https://github.com/tigawanna/app-installer";
const INSTALLER_FILES = `${INSTALLER_REPO}/releases/latest/download`;

/** App Installer: a small program that installs, updates and removes the desktop apps. */
export const INSTALLER_DOWNLOADS = [
  { platform: "Windows", href: `${INSTALLER_FILES}/app-installer-windows-amd64.exe` },
  { platform: "macOS", href: `${INSTALLER_FILES}/app-installer-darwin-universal.zip` },
  { platform: "Linux", href: `${INSTALLER_FILES}/app-installer-linux-amd64` },
] as const;

/** The command for the visitor's own OS; Linux/macOS when it can't tell. */
export function installCommandForThisDevice() {
  const windows = typeof navigator !== "undefined" && /windows/i.test(navigator.userAgent);
  return windows ? INSTALL_COMMANDS.windows : INSTALL_COMMANDS.unix;
}
