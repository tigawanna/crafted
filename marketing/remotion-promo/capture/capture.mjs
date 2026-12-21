// Signs up a throwaway account on the local Auth Emulator, imports the
// fictional résumé in resume-docs.mjs through the Prompt tab, and captures
// 1440x900 @2x dark screenshots into ../public/screens. See ../README.md.
import { chromium, selectors } from "playwright-core";
import { mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkOpenInClaude } from "./check-open-in.mjs";
import { docs } from "./resume-docs.mjs";

const out = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "../public/screens");
mkdirSync(out, { recursive: true });
const base = process.env.CAPTURE_BASE_URL ?? "http://localhost:3040";
// Reuse the Chromium that Playwright already downloaded for the web E2E suite.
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
  permissions: ["clipboard-read", "clipboard-write"],
});
// Hide dev-only overlays (TanStack devtools, fps counter), as the landing-clip stage does.
await ctx.addInitScript(() => {
  const tidy = () => {
    for (const el of document.querySelectorAll('[aria-label="Open TanStack Devtools"]')) {
      el.style.setProperty("display", "none", "important");
    }
    for (const el of document.querySelectorAll("body *")) {
      if (String(el.className).includes("go350417626")) el.style.display = "none";
      const text = el.textContent?.trim() ?? "";
      if (el.children.length === 0 && /^\d+ fps$/.test(text)) {
        (el.closest("button,div") ?? el).style.display = "none";
      }
    }
  };
  addEventListener("DOMContentLoaded", () => {
    tidy();
    new MutationObserver(tidy).observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  });
});
const page = await ctx.newPage();
page.on("console", (m) => {
  if (m.type() === "error") console.log("console:", m.text().slice(0, 160));
});

async function shot(name, settle = 1500) {
  await page.waitForTimeout(settle);
  await page.evaluate(() => {
    scrollTo(0, 0);
    for (const el of document.querySelectorAll("*")) if (el.scrollTop > 0) el.scrollTop = 0;
  });
  await page.waitForTimeout(300);
  await page.mouse.move(1435, 895);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log("saved", name);
}

const reply = (doc) =>
  `Here is your tailored résumé:\n\`\`\`json\n${JSON.stringify(doc, null, 2)}\n\`\`\``;

async function pasteReply(doc) {
  await page.getByRole("tab", { name: "Prompt" }).click();
  await page.getByTestId("prompt-copy-section").waitFor();
  await page.getByTestId("prompt-result-input").fill(reply(doc));
}

// Throwaway account on the local Auth Emulator (project test-firebase).
const suffix = Date.now().toString(36);
const password = `promo-${suffix}-pass`;
await page.goto(`${base}/auth/signup`);
await page.getByLabel("First name", { exact: true }).fill("Amara");
await page.getByLabel("Last name", { exact: true }).fill("Okafor");
await page.getByLabel("Email", { exact: true }).fill(`amara-${suffix}@example.com`);
await page.getByLabel("Password", { exact: true }).fill(password);
await page.getByLabel("Confirm password", { exact: true }).fill(password);
await page.getByRole("button", { name: "Create an account" }).click();
await page.waitForURL("**/dashboard", { timeout: 60_000 });

// Verify the address through the emulator, as apps/web/e2e/support/auth.ts does.
const auth = "http://127.0.0.1:9199";
const email = `amara-${suffix}@example.com`;
const signIn = await fetch(
  `${auth}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=e2e`,
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  },
).then((r) => r.json());
// An account already on the waitlist, so the claim-your-seat banner stays away.
await fetch(`${auth}/identitytoolkit.googleapis.com/v1/projects/test-firebase/accounts:update`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer owner" },
  body: JSON.stringify({
    localId: signIn.localId,
    customAttributes: JSON.stringify({ waitlist: true }),
  }),
});
await fetch(`${auth}/identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=e2e`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ requestType: "VERIFY_EMAIL", idToken: signIn.idToken }),
});
const { oobCodes } = await fetch(`${auth}/emulator/v1/projects/test-firebase/oobCodes`).then((r) =>
  r.json(),
);
const code = oobCodes.filter((c) => c.email === email && c.requestType === "VERIFY_EMAIL").at(-1);
await page.goto(`${base}/auth/action?mode=verifyEmail&oobCode=${encodeURIComponent(code.oobCode)}`);
await page.getByTestId("email-verified").waitFor({ timeout: 30_000 });
await page.goto(`${base}/dashboard`);
await page.getByText("Let's get crafting").waitFor({ timeout: 60_000 });
await shot("dashboard");

await page.goto(`${base}/resumes`);
await page.getByTestId("resumes-list-page").waitFor({ timeout: 60_000 });
await page.getByTestId("add-resumes-btn").click();
const dialog = page.getByRole("dialog", { name: "New Résumé" });
await dialog.getByPlaceholder("e.g. Backend Engineer — Acme").fill("Backend Engineer — Payments");
await dialog.getByRole("button", { name: "Create" }).click();
await dialog.waitFor({ state: "hidden" });
await page.getByTestId("resumes-table").getByText("Backend Engineer — Payments").first().click();
await page.getByTestId("resume-workbench").waitFor();

await pasteReply(docs.base);
await shot("prompt-pasted", 5000);

await checkOpenInClaude({ ctx, page });
await page.waitForTimeout(2500);
await page.getByTestId("prompt-result-import").click();
await page.getByText("Résumé imported").waitFor({ timeout: 20_000 });
await page.waitForTimeout(1500);
await shot("edit");

await page.getByRole("tab", { name: "Preview" }).click();
await shot("preview", 5000);
await page.getByRole("tab", { name: "JSON" }).click();
await shot("json", 2000);
await page.getByRole("tab", { name: "Preview" }).click();
await page.getByText("PDF", { exact: true }).first().click();
await shot("preview-pdf", 6000);

await pasteReply(docs.tailored);
await page.getByTestId("prompt-result-import").click();
try {
  await page.getByTestId("resume-import-review").waitFor({ timeout: 20_000 });
} catch (error) {
  await page.screenshot({ path: `${out}/debug-review.png` });
  throw error;
}
await shot("import-review", 1500);
await page.getByTestId("resume-import-apply").click();
await page.getByTestId("resume-import-review").waitFor({ state: "hidden" });
await page.getByRole("tab", { name: "Preview" }).click();
await shot("preview-tailored", 5000);

await page.getByRole("tab", { name: "AI" }).click();
await shot("ai", 2500);

for (const [name, path] of [
  ["resumes", "/resumes"],
  ["experiences", "/experiences"],
  ["skills", "/skill-groups"],
  ["jobs", "/jobs"],
  ["cover-letters", "/cover-letters"],
]) {
  // A full load reopens the in-browser database behind a splash screen.
  await page.goto(`${base}${path}`);
  await page
    .getByRole("link", { name: "Dashboard" })
    .first()
    .waitFor({ timeout: 60_000 })
    .catch(() => {});
  await shot(name, 6000);
}

await browser.close();
