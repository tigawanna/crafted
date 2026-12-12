// Builds a universal (Apple Silicon + Intel) CraVfted.app for releases.
// Run on macOS from the repo root after the desktop frontend is built:
//   APP_VERSION=0.1.0 GO_LDFLAGS="-X ..." node scripts/package-macos.mjs
// The bundle reuses apps/desktop/build/darwin/Info.plist, which registers the
// cravfted:// scheme that browser sign-in hands the session back through.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const desktopDirectory = path.join(repositoryRoot, "apps", "desktop");
const darwinDirectory = path.join(desktopDirectory, "build", "darwin");
const binDirectory = path.join(desktopDirectory, "build", "bin");
const appBundle = path.join(binDirectory, "cravfted.app");
const archDirectory = path.join(binDirectory, "darwin-arch");
const appVersion = (process.env.APP_VERSION ?? "0.0.1").replace(/^(desktop-)?v/, "");
const extraLdflags = process.env.GO_LDFLAGS ?? "";

function run({ command, args, env = process.env }) {
  const result = spawnSync(command, args, { cwd: desktopDirectory, stdio: "inherit", env });
  if (result.error || result.status !== 0) {
    throw new Error(result.error?.message ?? `${command} exited with ${result.status}`);
  }
}

fs.rmSync(appBundle, { recursive: true, force: true });
fs.rmSync(archDirectory, { recursive: true, force: true });
fs.mkdirSync(path.join(appBundle, "Contents", "MacOS"), { recursive: true });
fs.mkdirSync(path.join(appBundle, "Contents", "Resources"), { recursive: true });
fs.mkdirSync(archDirectory, { recursive: true });

const binaries = [];
for (const arch of ["amd64", "arm64"]) {
  const output = path.join(archDirectory, `cravfted-${arch}`);
  run({
    command: "go",
    args: [
      "build",
      "-tags",
      "production",
      "-trimpath",
      "-buildvcs=false",
      "-ldflags",
      `-s -w ${extraLdflags}`.trim(),
      "-o",
      output,
      ".",
    ],
    env: { ...process.env, GOOS: "darwin", GOARCH: arch, CGO_ENABLED: "1" },
  });
  binaries.push(output);
}

run({
  command: "lipo",
  args: ["-create", ...binaries, "-output", path.join(appBundle, "Contents", "MacOS", "cravfted")],
});

// Stamp the release version into the checked-in plist.
const plist = fs
  .readFileSync(path.join(darwinDirectory, "Info.plist"), "utf8")
  .replace(/(<key>CFBundleShortVersionString<\/key>\s*<string>)[^<]*/, `$1${appVersion}`)
  .replace(/(<key>CFBundleVersion<\/key>\s*<string>)[^<]*/, `$1${appVersion}`);
fs.writeFileSync(path.join(appBundle, "Contents", "Info.plist"), plist);

for (const file of ["icons.icns", "Assets.car"]) {
  fs.copyFileSync(
    path.join(darwinDirectory, file),
    path.join(appBundle, "Contents", "Resources", file),
  );
}

// Ad-hoc signature: Apple Silicon refuses to run unsigned arm64 code at all.
run({ command: "codesign", args: ["--force", "--deep", "--sign", "-", appBundle] });
fs.rmSync(archDirectory, { recursive: true, force: true });
console.log(`Packaged ${appBundle} (${appVersion})`);
