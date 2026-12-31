import { expect, test } from "@playwright/test";
import { expectToast } from "./resume-data/local-db";
import { signUpAdmin } from "./support/admin";
import { queryServerDb } from "./support/database";

test("grants and corrects a user's credits", async ({ page }) => {
  const admin = await signUpAdmin(page);
  await page.goto("/admin/users");
  await page.getByTestId("admin-users-filter").fill(admin.email);
  await page.getByTestId("admin-user-credits-link").click();

  const wallet = page.getByTestId("admin-user-wallet");
  const ledger = page.getByTestId("admin-user-ledger");
  await expect(wallet).toContainText("Bonus (carries over)1");

  await page.getByTestId("admin-grant-amount").fill("5");
  await page.getByTestId("admin-grant-reason").fill("thanks for testing");
  await page.getByTestId("admin-grant-submit").click();
  await expect(wallet).toContainText("Bonus (carries over)6");
  await expect(ledger).toContainText("thanks for testing");

  await page.getByTestId("admin-adjust-amount").fill("-4");
  await page.getByTestId("admin-adjust-reason").fill("one too many");
  await page.getByTestId("admin-adjust-submit").click();
  await expect(wallet).toContainText("Bonus (carries over)2");

  await page.getByTestId("admin-adjust-amount").fill("-9");
  await page.getByTestId("admin-adjust-reason").fill("too much");
  await page.getByTestId("admin-adjust-submit").click();
  await expectToast(page, "Could not adjust credits");
  await expect(wallet).toContainText("Bonus (carries over)2");
  await expect(ledger).not.toContainText("too much");
});

test("empties a table after a preview and a typed name", async ({ page }) => {
  await signUpAdmin(page);
  const table = `e2e_truncate_${Date.now()}`;
  await queryServerDb(`create table ${table} (id integer primary key, created_at timestamptz)`);
  try {
    await queryServerDb(`insert into ${table} values (1, '2001-01-01'), (2, now()), (3, now())`);
    const rows = async () => (await queryServerDb(`select id from ${table} order by id`)).length;
    const preview = page.getByTestId("admin-truncate-preview");
    const submit = page.getByTestId("admin-truncate-submit");
    const confirm = page.getByTestId("admin-truncate-confirm-input");

    await page.goto(`/admin/tables/${table}`);
    await page.getByTestId("admin-table-truncate").click();
    await expect(preview).toContainText("3 rows will be deleted");
    await expect(submit).toBeDisabled();

    // Only the row from 2001.
    await page.getByTestId("admin-truncate-scope-older").click();
    await page.getByTestId("admin-truncate-before").fill("2002-01-01T00:00");
    await expect(preview).toContainText("1 row will be deleted");
    await confirm.fill("something else");
    await expect(submit).toBeDisabled();
    await confirm.fill(table);
    await submit.click();
    await expectToast(page, `Deleted 1 rows from ${table}`);
    await expect(page.getByTestId("admin-table-row")).toHaveCount(2);
    expect(await rows()).toBe(2);

    await page.getByTestId("admin-table-truncate").click();
    await expect(preview).toContainText("2 rows will be deleted");
    await confirm.fill(table);
    await submit.click();
    await expect(page.getByTestId("admin-table-row")).toHaveCount(0);
    expect(await rows()).toBe(0);
  } finally {
    await queryServerDb(`drop table ${table}`);
  }

  // Sync's own tables are never emptied.
  await page.goto("/admin/tables/sync_event");
  await page.getByTestId("admin-table-truncate").click();
  await expect(page.getByTestId("admin-truncate-readonly")).toBeVisible();
  await expect(page.getByTestId("admin-truncate-submit")).toBeDisabled();
});
