// Renders apps/desktop/appicon.svg into every file that is drawn from it:
//
//   build/appicon.png                       1024x1024, the input to `wails3 generate icons`
//                                           and the Linux launcher icon scripts/install.sh fetches
//   frontend/public/favicon.svg             the webview's favicon
//   build/appicon.icon/Assets/glyph.svg     the macOS Icon Composer layer (logo only;
//                                           icon.json supplies the dark green background)
//
// Run from anywhere, then regenerate the .ico / .icns:
//   node apps/desktop/scripts/generate-appicon.mjs
//   (cd apps/desktop && wails3 task common:generate:icons)
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const require = createRequire(join(root, "package.json"));

function loadSharp() {
  try {
    return require("sharp");
  } catch {
    // sharp is a transitive dependency, so pnpm keeps it out of the root
    // node_modules; find it in the store instead.
    const pnpmStore = join(root, "node_modules", ".pnpm");
    const sharpPackage = readdirSync(pnpmStore).find((entry) => entry.startsWith("sharp@"));
    if (!sharpPackage) throw new Error("sharp is required to generate the desktop app icon");
    return require(join(pnpmStore, sharpPackage, "node_modules", "sharp"));
  }
}

const sharp = loadSharp();
const appDir = join(root, "apps", "desktop");
const source = join(appDir, "appicon.svg");

const png = join(appDir, "build", "appicon.png");
mkdirSync(dirname(png), { recursive: true });
await sharp(source).resize(1024, 1024).png().toFile(png);

copyFileSync(source, join(appDir, "frontend", "public", "favicon.svg"));

// The Icon Composer layer is the logo group alone, without the background rect.
const svg = readFileSync(source, "utf8");
const glyph = svg.replace(/\s*<!--[\s\S]*?-->/, "").replace(/\s*<rect[^>]*\/>/, "");
const layerDir = join(appDir, "build", "appicon.icon", "Assets");
mkdirSync(layerDir, { recursive: true });
writeFileSync(join(layerDir, "glyph.svg"), glyph);

console.log(
  "Wrote build/appicon.png, frontend/public/favicon.svg, build/appicon.icon/Assets/glyph.svg",
);
