#!/bin/sh
# Installs the CraVfted desktop app from the latest GitHub release.
# Usage: curl -fsSL https://raw.githubusercontent.com/tigawanna/crafted/main/scripts/install.sh | sh
# Optional: pipe with `sh -s -- desktop-v0.1.0` to pin a version instead of latest.
set -eu

REPO="tigawanna/crafted"
VERSION="${1:-latest}"

case "$(uname -s)" in
  Linux) os=linux ;;
  Darwin) os=darwin ;;
  *) echo "Unsupported OS: $(uname -s)" >&2; exit 1 ;;
esac

case "$(uname -m)" in
  x86_64 | amd64) ;;
  arm64 | aarch64) [ "$os" = darwin ] || { echo "Only amd64 Linux builds are published." >&2; exit 1; } ;;
  *) echo "Unsupported architecture: $(uname -m)" >&2; exit 1 ;;
esac

if [ "$os" = linux ]; then
  asset="cravfted-linux-amd64"
else
  asset="cravfted-darwin-universal.zip"
fi

# Prints the newest desktop release that has this platform's asset (its
# SHA256SUMS line is written after the file uploads, so a line means the file
# is there), skipping the newest release: that is the one that just failed.
previous_release_with_asset() {
  tags=$(curl -fsSL "https://api.github.com/repos/$REPO/releases?per_page=30" 2>/dev/null |
    sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' |
    grep '^desktop-v' | grep -v -e '-rc' -e '-beta' || true)
  first=1
  for tag in $tags; do
    if [ "$first" = 1 ]; then
      first=0
      continue
    fi
    if curl -fsSL "https://github.com/$REPO/releases/download/$tag/SHA256SUMS" 2>/dev/null |
      awk -v name="$asset" '$2 == name { found = 1 } END { exit !found }'; then
      echo "$tag"
      return 0
    fi
  done
  return 1
}

# The Linux + Windows release is published before the macOS build attaches,
# so "latest" can briefly (or, when the macOS job failed, for good) lack this
# platform's asset.
no_asset_for_latest() {
  echo "The latest release has no $asset yet." >&2
  echo "It may still be publishing, or its macOS build failed to attach." >&2
  if previous=$(previous_release_with_asset); then
    echo "Install the newest release that has it instead:" >&2
    echo "  curl -fsSL https://raw.githubusercontent.com/$REPO/main/scripts/install.sh | sh -s -- $previous" >&2
  else
    echo "Pick an older release at https://github.com/$REPO/releases" >&2
  fi
  exit 1
}

if [ "$VERSION" = latest ]; then
  base="https://github.com/$REPO/releases/latest/download"
else
  base="https://github.com/$REPO/releases/download/$VERSION"
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT INT TERM

echo "Downloading $asset ($VERSION)..."
if ! curl -fsSL "$base/$asset" -o "$tmp/$asset"; then
  if [ "$VERSION" = latest ]; then
    no_asset_for_latest
  fi
  echo "Could not download $asset from $base" >&2
  exit 1
fi
curl -fsSL "$base/SHA256SUMS" -o "$tmp/SHA256SUMS"

# Refuse to install anything whose hash doesn't match the release's SHA256SUMS.
expected=$(awk -v name="$asset" '$2 == name { print $1 }' "$tmp/SHA256SUMS")
if [ -z "$expected" ]; then
  if [ "$VERSION" = latest ]; then
    no_asset_for_latest
  fi
  echo "No checksum found for $asset in $VERSION" >&2
  exit 1
fi
if command -v sha256sum >/dev/null 2>&1; then
  actual=$(sha256sum "$tmp/$asset" | awk '{ print $1 }')
elif command -v shasum >/dev/null 2>&1; then
  actual=$(shasum -a 256 "$tmp/$asset" | awk '{ print $1 }')
else
  echo "Need sha256sum or shasum to verify the download." >&2
  exit 1
fi
if [ "$actual" != "$expected" ]; then
  echo "Checksum mismatch: expected $expected, got $actual" >&2
  exit 1
fi
echo "Checksum verified."

if [ "$os" = linux ]; then
  install_dir=${CRAVFTED_INSTALL_DIR:-"$HOME/.local/bin"}
  mkdir -p "$install_dir"
  install -m 755 "$tmp/$asset" "$install_dir/cravfted"

  # The dock links a running window to its launcher by app ID: on Wayland the
  # .desktop file name must equal the GTK application ID set in main.go
  # (Linux.ApplicationID), and on X11 StartupWMClass must match the window
  # class, which Wails also sets to that ID once it is given. A mismatch shows a generic icon in the dock even when the launcher
  # itself has the right one.
  app_id="com.cravfted.desktop"
  data_dir=${XDG_DATA_HOME:-"$HOME/.local/share"}
  applications="$data_dir/applications"
  icon_dir="$data_dir/icons/hicolor/512x512/apps"
  if [ "$VERSION" = latest ]; then ref=main; else ref="$VERSION"; fi
  icon_name=applications-office
  # The icon is cosmetic: a failed download must not fail the install.
  if mkdir -p "$icon_dir" 2>/dev/null &&
    curl -fsSL "https://raw.githubusercontent.com/$REPO/$ref/apps/desktop/build/appicon.png" \
      -o "$tmp/cravfted.png"; then
    install -m 644 "$tmp/cravfted.png" "$icon_dir/cravfted.png"
    icon_name=cravfted
  else
    echo "Could not fetch the app icon; using a generic one."
  fi

  if mkdir -p "$applications" 2>/dev/null; then
    # MimeType + %u make this launcher the handler for cravfted:// links, so
    # browser sign-in can hand the session back to the app. Without it the app
    # falls back to a localhost callback (see apps/desktop/internal/auth/deeplink_linux.go).
    cat > "$applications/$app_id.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=CraVfted
Comment=Résumés, cover letters and job applications, offline-first
Exec=$install_dir/cravfted %u
Icon=$icon_name
Terminal=false
Categories=Office;Utility;
MimeType=x-scheme-handler/cravfted;
StartupWMClass=$app_id
StartupNotify=true
EOF
    command -v xdg-mime >/dev/null 2>&1 &&
      xdg-mime default "$app_id.desktop" x-scheme-handler/cravfted 2>/dev/null || true
    command -v update-desktop-database >/dev/null 2>&1 &&
      update-desktop-database -q "$applications" 2>/dev/null || true
    command -v gtk-update-icon-cache >/dev/null 2>&1 &&
      gtk-update-icon-cache -q -t "$data_dir/icons/hicolor" 2>/dev/null || true
  fi

  echo "Installed $install_dir/cravfted"
  case ":$PATH:" in
    *":$install_dir:"*) ;;
    *) echo "Add $install_dir to your PATH to launch it by name." ;;
  esac
else
  unzip -q "$tmp/$asset" -d "$tmp/bundle"
  apps_dir=${CRAVFTED_APPS_DIR:-"$HOME/Applications"}
  mkdir -p "$apps_dir"
  rm -rf "$apps_dir/cravfted.app"
  mv "$tmp/bundle/cravfted.app" "$apps_dir/"
  echo "Installed $apps_dir/cravfted.app"
  echo "On first launch: right-click the app and choose Open."
fi
