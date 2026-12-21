// "Open in Claude" should open a new tab at claude.ai/new with the prompt in
// ?q=. The chat sites are never loaded: each request is logged and aborted.
export async function checkOpenInClaude({ ctx, page }) {
  const chatRequests = [];
  await ctx.route(/chatgpt\.com|claude\.ai|gemini\.google\.com|deepseek\.com/, (route) => {
    chatRequests.push(route.request().url());
    return route.abort();
  });
  await page.getByTestId("open-in-claude").click();
  await page.waitForTimeout(2000);
  for (const href of chatRequests) {
    const opened = new URL(href);
    const length = opened.searchParams.get("q")?.length ?? 0;
    console.log("open-in-claude", `${opened.origin}${opened.pathname}`, `q=${length} chars`);
  }
  for (const other of ctx.pages().filter((p) => p !== page)) await other.close();
  await page.bringToFront();
}
