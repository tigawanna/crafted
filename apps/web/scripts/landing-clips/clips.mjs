// One entry per landing clip. `ready` waits for the page to settle before
// recording counts; `play` is what ends up in the clip (keep it under ~5s).
export const CLIPS = {
  "start-from-job": {
    path: "/dashboard",
    async ready({ page }) {
      await page.waitForSelector("[data-test=dashboard-open-assistant]");
      await page.waitForTimeout(1500);
    },
    async play({ page }) {
      await page.waitForTimeout(500);
      const card = await page.locator("[data-test=dashboard-open-assistant]").boundingBox();
      await page.mouse.move(card.x + card.width * 0.45, card.y + card.height * 0.55, {
        steps: 30,
      });
      await page.waitForTimeout(450);
      await page.mouse.down();
      await page.waitForTimeout(90);
      await page.mouse.up();
      await page.waitForTimeout(550);
      const input = await page.locator("[data-test-id=dashboard-assistant-input]").boundingBox();
      await page.mouse.move(input.x + 120, input.y + input.height / 2, { steps: 28 });
      await page.waitForTimeout(1900);
    },
  },
};
