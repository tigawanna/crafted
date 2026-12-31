import { expect, test, type Page } from "@playwright/test";
import { signUp, verifyEmail } from "./support/auth";

/** Production hides the Credits page unless the web app is built with this on. */
const creditsPageEnabled = process.env.E2E_CREDITS_ENABLED === "true";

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
    creditsPageEnabled ? "20 résumé credits" : "20 résumé credits · spend paused",
  );
});

test("shows the wallet and ledger on the Credits page", async ({ page }) => {
  test.skip(!creditsPageEnabled, "run with E2E_CREDITS_ENABLED=true");
  await getPremium(page);
  await page.goto("/credits");
  await expect(page.getByTestId("credits-summary")).toContainText("20credits available");
  await expect(page.getByTestId("credits-summary")).toContainText("20 monthly");
  await expect(page.getByTestId("credits-ledger-row")).toHaveCount(1);
  await expect(page.getByTestId("credits-ledger-row")).toContainText("Monthly grant");
});

test("says so when the Credits page is switched off", async ({ page }) => {
  test.skip(creditsPageEnabled, "run without E2E_CREDITS_ENABLED");
  await signUp(page);
  await page.goto("/credits");
  await expect(page.getByTestId("credits-disabled")).toBeVisible();
});
