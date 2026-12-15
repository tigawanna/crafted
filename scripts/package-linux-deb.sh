#!/bin/sh
# Packages the Linux release binary as a Debian .deb:
#   scripts/package-linux-deb.sh <binary> <version>
# Writes <binary-dir>/cravfted_<version>_amd64.deb.
#
# The layout mirrors scripts/install.sh: the binary in /usr/bin, the desktop
# entry named after the GTK application ID (Wayland matches windows to it),
# and the icon. Unlike the script install, /usr/bin is root-owned and owned by
# dpkg, so the app's own updater cannot replace it: .deb users update through
# the package manager.
set -eu

if [ $# -ne 2 ]; then
  echo "usage: $0 <binary> <version>" >&2
  exit 1
fi

binary=$1
version=$2
app_id=com.cravfted.desktop
root_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
output="$(dirname -- "$binary")/cravfted_${version}_amd64.deb"

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT INT TERM

pkg=$work/cravfted
mkdir -p "$pkg/DEBIAN" \
  "$pkg/usr/bin" \
  "$pkg/usr/share/applications" \
  "$pkg/usr/share/icons/hicolor/512x512/apps"

install -m 755 "$binary" "$pkg/usr/bin/cravfted"
install -m 644 "$root_dir/apps/desktop/build/appicon.png" \
  "$pkg/usr/share/icons/hicolor/512x512/apps/cravfted.png"

# The same entry install.sh writes: %u hands cravfted:// sign-in links to the
# app, and the file name equals the GTK application ID so Wayland links the
# window (and its dock icon) to it.
cat > "$pkg/usr/share/applications/$app_id.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=CraVfted
Comment=Résumés, cover letters and job applications, offline-first
Exec=cravfted %u
Icon=cravfted
Terminal=false
Categories=Office;Utility;
MimeType=x-scheme-handler/cravfted;
StartupWMClass=$app_id
StartupNotify=true
EOF

installed_size=$(du -sk "$pkg" | cut -f1)
cat > "$pkg/DEBIAN/control" <<EOF
Package: cravfted
Version: $version
Architecture: amd64
Maintainer: tigawanna <tigawanna@users.noreply.github.com>
Section: utils
Priority: optional
Installed-Size: $installed_size
Homepage: https://github.com/tigawanna/crafted
Depends: libgtk-3-0, libwebkit2gtk-4.1-0, libsoup-3.0-0
Description: CraVfted desktop
 Résumés, cover letters and job applications, offline-first.
EOF

dpkg-deb --build --root-owner-group "$pkg" "$output"
echo "Packaged $output"
