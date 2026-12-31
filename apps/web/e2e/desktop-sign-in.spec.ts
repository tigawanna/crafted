import { expect, test } from "@playwright/test";
import { z } from "zod";
import { apiOrigin, signUp, verifyEmail } from "./support/auth";
import { queryServerDb } from "./support/database";
import { exchangeCustomToken, startDesktopSignIn } from "./support/desktop";

test("signs the desktop app in through the browser", async ({ page }) => {
  const credentials = await signUp(page);
  await verifyEmail(page, credentials);
  const desktop = await startDesktopSignIn();
  try {
    await page.goto(desktop.page);
    await expect(page.getByTestId("desktop-handoff")).toContainText(credentials.email);
    await page.getByTestId("desktop-handoff-continue").click();
    const { code, state } = await desktop.callback;
    expect(state).toBe(desktop.state);
    if (!code) throw new Error("The browser came back without a code");

    const redeemed = await desktop.redeem({ code });
    expect(redeemed.status).toBe(200);
    const { customToken } = z.object({ customToken: z.string() }).parse(await redeemed.json());

    // The desktop's own session reaches the API as the same person, not a new one.
    const access = await fetch(`${apiOrigin}/api/sync/access`, {
      headers: { Authorization: `Bearer ${await exchangeCustomToken({ customToken })}` },
    });
    expect(access.status).toBe(200);
    expect(
      await queryServerDb(`select id from "user" where email = ?`, [credentials.email]),
    ).toHaveLength(1);

    expect((await desktop.redeem({ code })).status).toBe(400); // works once
  } finally {
    desktop.close();
  }
});

test("refuses a code from another app", async ({ page }) => {
  await signUp(page);
  const desktop = await startDesktopSignIn();
  try {
    await page.goto(desktop.page);
    await page.getByTestId("desktop-handoff-continue").click();
    const { code } = await desktop.callback;
    if (!code) throw new Error("The browser came back without a code");
    const stolen = await desktop.redeem({ code, codeVerifier: "x".repeat(43) });
    expect(stolen.status).toBe(400);
  } finally {
    desktop.close();
  }
});
