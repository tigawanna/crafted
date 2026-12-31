import { expect, test, type Page } from "@playwright/test";
import { signUp, verifyEmail } from "./support/auth";

/** Off, as in production: the wallet shows, but a new résumé costs nothing. */
const spendEnabled = process.env.E2E_CREDITS_ENABLED === "true";

/** Joins the waitlist from the profile, which gives the account premium and this month's credits. */
async function getPremium(page: Page) {
  await verifyEmail(page, await signUp(page));
  await page.goto("/profile");
  await page.getByTestId("profile-waitlist-join").click();
  await page.getByTestId("waitlist-join-submit").click();
  await expect(page.getByTestId("profile-waitlist-join")).toBeHidden();
}

test("shows the wallet in Settings", async ({ page }) => {
  await getPremium(page);
  await page.goto("/settings");
  await expect(page.getByTestId("settings-credits-value")).toHaveText(
    spendEnabled ? "20 résumé credits" : "20 résumé credits · spend paused",
  );
});

test("shows the wallet and ledger on the Credits page", async ({ page }) => {
  await getPremium(page);
  await page.goto("/credits");
  await expect(page.getByTestId("credits-summary")).toContainText("20credits available");
  await expect(page.getByTestId("credits-summary")).toContainText("20 monthly");
  await expect(page.getByTestId("credits-ledger-row")).toHaveCount(1);
  await expect(page.getByTestId("credits-ledger-row")).toContainText("Monthly grant");
  await expect(page.getByTestId("credits-spend-paused")).toHaveCount(spendEnabled ? 0 : 1);
});
