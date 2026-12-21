// Captures the real desktop app (Go store, LiteRT embeddings, MCP) running in
// Wails server mode on a throwaway library. Run library.mjs + agent.mjs first;
// see ../../README.md ("Desktop cut"). Writes to ../../public/screens/desktop.
import { chromium, selectors } from "playwright-core";
import { mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { paletteQuery } from "./library.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? join(here, "../../public/screens/desktop");
mkdirSync(out, { recursive: true });
const base = process.env.DESKTOP_APP_URL ?? "http://127.0.0.1:8399";
const cache = join(process.env.HOME ?? "", ".cache/ms-playwright");
const chromiumDir = readdirSync(cache)
  .filter((dir) => /^chromium-\d+$/.test(dir))
  .sort()
  .at(-1);
const exe = join(cache, chromiumDir ?? "", "chrome-linux64/chrome");

selectors.setTestIdAttribute("data-test");
const browser = await chromium.launch({ executablePath: exe });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: Number(process.env.SCALE ?? 2),
  colorScheme: "dark",
});
// The WebView gets window._wails.environment from the Go host; a plain browser
// on the server-mode build does not, so set what Linux would inject. Bound
// calls then go over HTTP to the same Go services. The "dev build" label in
// the status bar only shows in unreleased builds, so it is hidden.
await ctx.addInitScript(() => {
  const wails = { flags: {}, environment: { OS: "linux", Arch: "amd64", Debug: false } };
  Object.assign(window, { _wails: { ...wails, invoke: () => {} } });
  const tidy = () => {
    for (const el of document.querySelectorAll('[data-test="desktop-status-version"]')) {
      el.style.setProperty("visibility", "hidden", "important");
    }
  };
  addEventListener("DOMContentLoaded", () => {
    tidy();
    new MutationObserver(tidy).observe(document.body, { childList: true, subtree: true });
  });
});
const page = await ctx.newPage();
page.on("console", (m) => {
  if (m.type() === "error") console.log("console:", m.text().slice(0, 160));
});

async function shot(name, settle = 2500) {
  await page.waitForTimeout(settle);
  await page.evaluate(() => {
    for (const el of document.querySelectorAll("*")) if (el.scrollTop > 0) el.scrollTop = 0;
  });
  await page.mouse.move(1435, 895);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log("saved", name);
}

// Server mode has no SPA fallback for deep links, so move through the sidebar.
const nav = (label) => page.getByRole("link", { name: label, exact: true }).first().click();

await page.goto(base);
await page.getByTestId("desktop-statusbar").waitFor({ timeout: 30_000 });

// Ctrl+K first, while only the Dashboard tab is open. Keyword hits show at
// once; hits by meaning arrive after the query embeds on this machine.
await page.waitForTimeout(2000);
await page.keyboard.press("Control+k");
await page.getByTestId("command-palette-input").pressSequentially(paletteQuery, { delay: 40 });
await page.getByTestId("command-palette-results").waitFor();
await page
  .getByTestId("command-palette-refining")
  .waitFor({ state: "detached", timeout: 30_000 })
  .catch(() => {});
await shot("palette", 2000);
await page.keyboard.press("Escape");

await nav("Resumes");
await page.getByText("Backend – Sample Fintech").filter({ visible: true }).first().click();
await page.getByTestId("resume-workbench").waitFor({ timeout: 30_000 });
await shot("resume-edit");
await page.getByRole("tab", { name: "Preview" }).click();
await page.getByText("PDF", { exact: true }).first().click();
await shot("resume-pdf", 5000);

await nav("Jobs");
await page.getByText("Backend Engineer, Payments").filter({ visible: true }).first().waitFor();
await shot("jobs");

await page.getByRole("button", { name: "Resume Data" }).first().click();
await nav("Experiences");
await shot("experiences");

await nav("Embeddings");
await shot("embeddings-models");
await page.getByRole("tab", { name: "Stored vectors" }).click();
await shot("embeddings-vectors");
await page.getByRole("tab", { name: "Activity" }).click();
await shot("embeddings-activity");

await nav("Sync events");
await shot("outbox");

await browser.close();
