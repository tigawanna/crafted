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

`install.sh` downloads from the newest release. When that release has no build
for your platform yet (the macOS build attaches after the release is
published), it stops and prints the command that installs the newest release
that does.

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
- `SHA256SUMS`: the output of `sha256sum *` over the files above
- `<file>.sig` for each of the three apps, once updates are signed (below)

The Linux build also publishes `cravfted_<version>_amd64.deb` for Debian and
Ubuntu. The install scripts do not use it: a `.deb` lives in root-owned
`/usr/bin`, where the app's updater cannot replace it, so `.deb` installs
update through the package manager.

The scripts download from `releases/latest`, so the newest release on the repo
must be a desktop release.

## Publishing a release

`.github/workflows/desktop-release.yml` builds all three platforms for one
tag. The Linux and Windows builds publish the GitHub release as soon as they
pass; macOS builds in parallel and attaches its bundle, signature and
`SHA256SUMS` lines to the same release when it finishes. Linux and Windows
users get the release immediately, and a slow or unavailable macOS runner
cannot hold it up. It only runs for commits on `main`:

```bash
git checkout main && git pull
git tag desktop-v0.1.0
git push origin desktop-v0.1.0
```

You can also start it from the Actions tab with `main` selected. A tag pushed
from a feature branch fails at the first job.

If the macOS job fails (no runner, a flaky build), use **Re-run failed jobs**
on the run: it re-runs macOS and the job that attaches it, without rebuilding
or republishing Linux and Windows. Until macOS attaches, the release has no
macOS asset, so macOS installs and updates fail and retry later.

Before the first release, set two repository variables (Settings → Secrets and
variables → Actions → Variables): `DESKTOP_API_URL` and `DESKTOP_WEB_URL`. They
are compiled into the app as its production sign-in and sync endpoints. They
are public values, not secrets.

## In-app updates

Release builds (`-tags production`) check `releases/latest` on launch and every
6 hours (`internal/updater`). When a newer `desktop-v*` release exists they open
the built-in Wails updater window, download the asset for the platform, verify
it and swap it in. Dev builds never check. The workflow stamps the version from
the tag (`desktop-v0.2.0` → `0.2.0`) into `internal/buildinfo.Version`.

### Signing updates

Without a key the updater only checks the download against `SHA256SUMS`, which
comes from the same release. With a key, every release must carry Ed25519
signatures made with a secret that never leaves GitHub. To turn it on once:

```bash
cd apps/desktop
go run ./cmd/release-sign keygen internal/updater/updater-public-key.txt ~/cravfted-updater.key
```

1. Add the contents of `~/cravfted-updater.key` as the repository secret
   `UPDATER_SIGNING_KEY` (Settings → Secrets and variables → Actions → Secrets),
   then delete the file or keep it in a password manager.
2. Commit `internal/updater/updater-public-key.txt`.

From then on the release workflow refuses to publish without the secret, and
every app built with the key rejects unsigned releases. Losing the secret means
installed copies can no longer update themselves; they would need a manual
reinstall from a release signed with a new key.
