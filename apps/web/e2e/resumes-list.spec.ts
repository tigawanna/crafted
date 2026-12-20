import { expect, test, type Locator, type Page } from "@playwright/test";
import { resumeDocumentV1Schema } from "@repo/isomorphic/resume/schema";
import {
  clickTableRowAction,
  expectToast,
  reloadAfterLocalWrites,
  ROW_SELECTOR,
  waitForLocalDb,
  waitForLocalWrites,
} from "./resume-data/local-db";
import { signUp } from "./support/auth";
import { createAndOpenResume } from "./support/resume-workflow";

test("manages resumes from the list route and the actions sheet", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const { uniqueId } = await signUp(page);
  const name = `List Resume ${uniqueId}`;
  const copyName = `${name} (copy)`;

  await createAndOpenResume(page, name);

  await openResumeList(page);
  const original = resumeCard(page, name);
  await expect(original).toBeVisible();

  await clickTableRowAction(page, "resumes-table", "clone", name);
  await expectToast(page, "Résumé cloned");
  await expect(page.getByTestId("resume-workbench")).toBeVisible();
  await expect(page.getByTestId("metadata-form").getByLabel("Resume Name")).toHaveValue(copyName);

  await openResumeList(page);
  await expect(original).toBeVisible();
  const clone = resumeCard(page, copyName);
  await expect(clone).toBeVisible();

  await clickTableRowAction(page, "resumes-table", "delete", copyName);
  await expectToast(page, "Résumé deleted");
  await expect(clone).toBeHidden();

  await reloadAfterLocalWrites(page);
  await expect(page.getByTestId("resumes-list-page")).toBeVisible();
  await expect(original).toBeVisible();
  await expect(resumeCard(page, copyName)).toBeHidden();

  // The same journey from inside the editor, through the actions sheet.
  await original.locator("[data-slot='card-title']").click();
  const metadata = page.getByTestId("metadata-form");
  await expect(metadata.getByLabel("Resume Name")).toHaveValue(name);

  // Copy JSON puts the open document on the clipboard.
  const sheet = await openActionsSheet(page);
  await sheet.getByTestId("export-resume-json-btn").click();
  await expectToast(page, "Résumé JSON copied");
  const copied = resumeDocumentV1Schema.parse(
    JSON.parse(await page.evaluate(() => navigator.clipboard.readText())),
  );
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  // Import replaces the résumé's contents from pasted JSON.
  const headline = `Imported headline ${uniqueId}`;
  await (await openActionsSheet(page)).getByTestId("import-resume-json-btn").click();
  const importDialog = page.getByTestId("import-resume-json-dialog");
  await importDialog
    .getByTestId("import-resume-json-input")
    .fill(JSON.stringify({ ...copied, header: { ...copied.header, headline } }));
  await importDialog.getByRole("button", { name: "Import", exact: true }).click();
  await expect(importDialog).toBeHidden();
  await expect.poll(() => rawJsonHeadline(page)).toBe(headline);
  await page.getByRole("tab", { name: "Edit" }).click();

  // Clone opens the copy, which keeps the imported contents.
  await (await openActionsSheet(page)).getByTestId("clone-resume-btn").click();
  await expectToast(page, `Cloned as “${copyName}”`);
  await expect(metadata.getByLabel("Resume Name")).toHaveValue(copyName);
  expect(await rawJsonHeadline(page)).toBe(headline);

  // Delete asks first, then returns to the list without the copy.
  await (await openActionsSheet(page)).getByTestId("delete-resume-btn").click();
  await page.getByTestId("delete-resume-dialog").getByTestId("delete-resume-confirm").click();
  await expectToast(page, `Deleted “${copyName}”`);
  await expect(page.getByTestId("resumes-list-page")).toBeVisible();
  await expect(resumeCard(page, copyName)).toBeHidden();
  await expect(original).toBeVisible();
});

/** The open résumé's `header.headline`, read from the JSON tab's raw view. */
async function rawJsonHeadline(page: Page) {
  await page.getByRole("tab", { name: "JSON" }).click();
  const jsonTab = page.getByTestId("resume-json-tab");
  await expect(jsonTab).toBeVisible();
  await page.getByRole("radio", { name: "Raw" }).click();
  const raw = await jsonTab.locator("textarea").inputValue();
  return resumeDocumentV1Schema.parse(JSON.parse(raw)).header.headline;
}

async function openActionsSheet(page: Page) {
  await page.getByTestId("resume-actions-btn").click();
  const sheet = page.getByTestId("resume-actions-sheet");
  await expect(sheet).toBeVisible();
  return sheet;
}

async function openResumeList(page: Page) {
  await waitForLocalWrites(page);
  await page.goto("/resumes");
  await waitForLocalDb(page);
  await expect(page.getByTestId("resumes-list-page")).toBeVisible();
}

function resumeCard(page: Page, name: string): Locator {
  const title = page
    .locator("[data-slot='card-title']")
    .filter({ hasText: new RegExp(`^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`) });
  return page.getByTestId("resumes-table").locator(ROW_SELECTOR).filter({ has: title });
}
