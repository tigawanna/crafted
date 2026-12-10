/*
 * Guard: the runners must bundle for the browser, since web and the desktop
 * WebView run them in the page. esbuild's browser platform refuses to resolve
 * Node built-ins (`node:fs`, `stream`, ...), so a server-only import anywhere
 * in the chain fails this test instead of failing in the app.
 */
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const entries = [
  "../resume/run-resume-chat.ts",
  "../dashboard/run-dashboard-chat.ts",
  "../client/local-connections.ts",
].map((path) => fileURLToPath(new URL(path, import.meta.url)));

describe("browser bundle", () => {
  it("bundles every runner without Node built-ins", { timeout: 60_000 }, async () => {
    const result = await build({
      entryPoints: entries,
      bundle: true,
      platform: "browser",
      format: "esm",
      write: false,
      outdir: "out",
      logLevel: "silent",
      metafile: true,
    });
    expect(result.errors).toEqual([]);
    const nodeInputs = Object.keys(result.metafile.inputs).filter((input) =>
      input.startsWith("node:"),
    );
    expect(nodeInputs).toEqual([]);
  });
});
