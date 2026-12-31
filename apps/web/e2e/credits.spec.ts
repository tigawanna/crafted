import { expect, test, type Page } from "@playwright/test";
import { signUp, verifyEmail } from "./support/auth";
import { createAndOpenResume } from "./support/resume-workflow";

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
  await expect(page.getByText("1 credit = 1 résumé").first()).toBeVisible({
    visible: spendEnabled,
  });
});

test("explains the Credits page to a free account, which can still create a résumé", async ({
  page,
}) => {
  test.skip(spendEnabled, "With spending on, a free account cannot create a résumé.");
  const { uniqueId } = await signUp(page);
  const creditCalls: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/credits")) creditCalls.push(request.url());
  });

  // Through the sidebar, so this also proves the link is there.
  await page.getByRole("link", { name: "Credits", exact: true }).click();
  await expect(page.getByTestId("credits-summary-locked")).toContainText("Join the waitlist below");
  await expect(page.getByTestId("credits-waitlist-card")).toBeVisible();
  await expect(page.getByTestId("credits-ledger-locked")).toBeVisible();
  await expect(page.getByTestId("credits-spend-paused")).toBeVisible();
  await expect(page.getByText("1 credit = 1 résumé")).toHaveCount(0);

  await page.goto("/resumes");
  await createAndOpenResume(page, `Free account ${uniqueId}`);
  await expect(page.getByTestId("premium-required-dialog")).toHaveCount(0);
  // The wallet is premium-only, so a free account must never ask for it.
  expect(creditCalls).toEqual([]);
});
