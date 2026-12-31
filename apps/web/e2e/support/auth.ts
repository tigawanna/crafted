import type { Page } from "@playwright/test";
import { z } from "zod";

export const apiOrigin = `http://127.0.0.1:${process.env.PLAYWRIGHT_API_PORT ?? 5041}`;
export const authEmulatorOrigin = "http://127.0.0.1:9199";
const firebaseProjectId = "test-firebase";

/** Signs in through the Auth Emulator's REST API and returns a fresh ID token. */
export async function emulatorIdToken({ email, password }: { email: string; password: string }) {
  const signIn = await fetch(
    `${authEmulatorOrigin}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=e2e`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  if (!signIn.ok) throw new Error(`Auth Emulator sign-in failed: ${signIn.status}`);
  return z.object({ idToken: z.string() }).parse(await signIn.json()).idToken;
}

export async function signUp(page: Page) {
  await page.addInitScript(() => {
    const hideDevtools = () => {
      for (const el of document.querySelectorAll('[aria-label="Open TanStack Devtools"]')) {
        (el as HTMLElement).style.setProperty("display", "none", "important");
      }
    };
    const observer = new MutationObserver(hideDevtools);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    hideDevtools();
  });

  const uniqueId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const email = `e2e-${uniqueId}@example.com`;
  const password = "test-password-123";

  await page.goto("/auth/signup");
  await page.getByLabel("First name", { exact: true }).fill("E2E");
  await page.getByLabel("Last name", { exact: true }).fill("User");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.waitForURL("**/dashboard");

  return { email, password, uniqueId };
}

/**
 * Web reaches the server only when it first needs it (sync), so a
 * fresh sign-up has no Postgres `user` row yet. Make that first authenticated
 * call now, with a Firebase ID token from the Auth Emulator, so tests can look
 * the user up before the page has synced anything.
 */
export async function ensureServerUser({ email, password }: { email: string; password: string }) {
  const idToken = await emulatorIdToken({ email, password });
  const access = await fetch(`${apiOrigin}/api/sync/access`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!access.ok) {
    throw new Error(`GET /api/sync/access failed: ${access.status} ${await access.text()}`);
  }
}

/**
 * Verifies the signed-up user's email the way a real user does: the emulator
 * sends a verification link, and the page opens it at `/auth/action`, which
 * applies the code and refreshes the session so the ID token says verified.
 * Managed sync needs a verified email.
 */
export async function verifyEmail(
  page: Page,
  { email, password }: { email: string; password: string },
) {
  const idToken = await emulatorIdToken({ email, password });
  const send = await fetch(
    `${authEmulatorOrigin}/identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=e2e`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestType: "VERIFY_EMAIL", idToken }),
    },
  );
  if (!send.ok) throw new Error(`Auth Emulator sendOobCode failed: ${send.status}`);

  const codes = await fetch(
    `${authEmulatorOrigin}/emulator/v1/projects/${firebaseProjectId}/oobCodes`,
  );
  const { oobCodes } = z
    .object({
      oobCodes: z.array(
        z.object({ email: z.string(), requestType: z.string(), oobCode: z.string() }),
      ),
    })
    .parse(await codes.json());
  const code = oobCodes
    .filter((entry) => entry.email === email && entry.requestType === "VERIFY_EMAIL")
    .at(-1);
  if (!code) throw new Error(`No verification code for ${email}`);

  await page.goto(`/auth/action?mode=verifyEmail&oobCode=${encodeURIComponent(code.oobCode)}`);
  await page.getByTestId("email-verified").waitFor();
}
