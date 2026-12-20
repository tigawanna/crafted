// Gets a page ready for recording: hides dev-only overlays, swaps the
// missing-key placeholder for a friendlier one, and draws a cursor (headless
// video has none) that follows page.mouse.
export async function prepareStage({ page }) {
  await page.evaluate(() => {
    const tidy = () => {
      for (const el of document.querySelectorAll("body *")) {
        const text = el.textContent?.trim() ?? "";
        const leaf = el.children.length === 0;
        if (leaf && /^\d+ fps$/.test(text)) (el.closest("button,div") ?? el).style.display = "none";
        if (String(el.className).includes("go350417626")) el.style.display = "none"; // TanStack devtools
        if (leaf && text === "Add an OpenRouter key to send.") el.style.display = "none";
      }
      for (const el of document.querySelectorAll("[aria-hidden=true].pointer-events-none")) {
        if (el.textContent?.startsWith("Add an OpenRouter key")) {
          el.textContent = "Paste a job description…";
        }
      }
    };
    tidy();
    new MutationObserver(tidy).observe(document.body, { childList: true, subtree: true });

    const cursor = document.createElement("div");
    cursor.innerHTML =
      '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2l16 9-7 2-3 7z" fill="white" stroke="black" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    Object.assign(cursor.style, {
      position: "fixed",
      left: "0",
      top: "0",
      zIndex: "99999",
      pointerEvents: "none",
      transform: "translate(900px,600px)",
    });
    document.body.append(cursor);
    addEventListener(
      "mousemove",
      (event) => {
        cursor.style.transform = `translate(${event.clientX - 3}px,${event.clientY - 2}px)`;
      },
      true,
    );
  });
  await page.mouse.move(900, 600);
  await page.waitForTimeout(300);
}
