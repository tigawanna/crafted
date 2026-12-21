// Captures the desktop app's UI from its browser preview (`pnpm desktop:ui`,
// seeded in-memory sample library) into ../public/screens. See ../README.md.
import { chromium, selectors } from "playwright-core";
import { mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const out = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "../public/screens");
mkdirSync(out, { recursive: true });
const base = process.env.DESKTOP_UI_URL ?? "http://127.0.0.1:6274";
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
  deviceScaleFactor: 2,
  colorScheme: "dark",
});
// The status bar's "Browser preview · in-memory data" label only exists in the
// preview, never in the installed app, so it is hidden.
await ctx.addInitScript(() => {
  const tidy = () => {
    for (const el of document.querySelectorAll("body *")) {
      if (el.childElementCount === 0 && /Browser preview/.test(el.textContent ?? "")) {
        el.closest("div")?.style.setProperty("visibility", "hidden", "important");
      }
    }
  };
  new MutationObserver(tidy).observe(document, {
    childList: true,
    subtree: true,
    characterData: true,
  });
});
const page = await ctx.newPage();

async function shot(name) {
  await page.waitForTimeout(2500);
  await page.mouse.move(1430, 890);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log("saved", name);
}

await page.goto(`${base}/resumes`);
await page.getByText("Full-stack (startup)").first().waitFor({ timeout: 30_000 });
await shot("desktop-resumes");
await page.getByText("Full-stack (startup)").first().click();
await page.getByTestId("resume-workbench").waitFor({ timeout: 30_000 });
await page.getByRole("tab", { name: "Prompt" }).click();
await shot("desktop-prompt");
await browser.close();
