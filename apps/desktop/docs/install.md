# Install the CraVfted desktop app

One command per platform. Each script downloads the release build, checks it
against the release's `SHA256SUMS`, refuses to install on a mismatch, and sets
the app up so it behaves like a normal installed app.

**Linux and macOS**

```bash
curl -fsSL https://raw.githubusercontent.com/tigawanna/crafted/main/scripts/install.sh | sh
```

**Windows (PowerShell)**

```powershell
irm https://raw.githubusercontent.com/tigawanna/crafted/main/scripts/install.ps1 | iex
```

Pin a version instead of the latest release:

```bash
curl -fsSL https://raw.githubusercontent.com/tigawanna/crafted/main/scripts/install.sh | sh -s -- desktop-v0.1.0
```

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/tigawanna/crafted/main/scripts/install.ps1))) desktop-v0.1.0
```

## What the scripts do

|                             | Linux (amd64)                                                                | macOS (universal)                                             | Windows (amd64)                                              |
| --------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------ |
| App                         | `~/.local/bin/cravfted` (`CRAVFTED_INSTALL_DIR` to change)                   | `~/Applications/cravfted.app` (`CRAVFTED_APPS_DIR` to change) | `%LOCALAPPDATA%\CraVfted\cravfted.exe`                       |
| Launcher                    | `~/.local/share/applications/com.cravfted.desktop.desktop` plus the app icon | The app bundle                                                | Start menu and desktop shortcuts                             |
| `cravfted://` sign-in links | Registered with `xdg-mime`                                                   | From the bundle's `Info.plist`                                | Registered under `HKCU\Software\Classes\cravfted` (no admin) |

Nothing needs root or admin rights.

The Linux launcher file is named after the app's GTK application ID
(`Linux.ApplicationID` in `main.go`). Keep the two in sync: on Wayland the dock
matches windows to launchers by that ID, and shows a generic icon otherwise.

If the `cravfted://` link isn't registered, sign-in still works through a
localhost callback (`auth/deeplink_linux.go`).

## Requirements

- **Linux:** GTK 3 and WebKitGTK 4.1. On Debian 12 / Ubuntu 23.04+:
  `sudo apt install libgtk-3-0 libwebkit2gtk-4.1-0 libsoup-3.0-0`
- **macOS:** the app isn't notarized. On first launch, right-click it and choose **Open**.
- **Windows:** WebView2 (included with Windows 11). The exe is unsigned, so
  SmartScreen may warn: choose **More info → Run anyway** after the checksum passes.

## Release assets the scripts expect

Each GitHub release on `tigawanna/crafted` must contain:

- `cravfted-linux-amd64`: the raw binary
- `cravfted-darwin-universal.zip`: a zip containing `cravfted.app`
- `cravfted-windows-amd64.exe`
- `SHA256SUMS`: the output of `sha256sum *` over the three files above

The scripts download from `releases/latest`, so the newest release on the repo
must be a desktop release.

## Publishing a release

`.github/workflows/desktop-release.yml` builds all three platforms and
publishes the release. It only runs for commits on `main`:

```bash
git checkout main && git pull
git tag desktop-v0.1.0
git push origin desktop-v0.1.0
```

You can also start it from the Actions tab with `main` selected. A tag pushed
from a feature branch fails at the first job.

Before the first release, set two repository variables (Settings → Secrets and
variables → Actions → Variables): `DESKTOP_API_URL` and `DESKTOP_WEB_URL`. They
are compiled into the app as its production sign-in and sync endpoints. They
are public values, not secrets.
