import type { Page } from "@playwright/test";
import { apiOrigin, emulatorIdToken, ensureServerUser, signUp, verifyEmail } from "./auth";
import { getUserIdByEmail, queryServerDb } from "./database";

/**
 * Signs up an admin with one bonus credit. The role is set in the database, as
 * the admin command line does. The grant makes the server send the new role to
 * Firebase, and verifying the email makes the page fetch a token that has it.
 */
export async function signUpAdmin(page: Page) {
  const credentials = await signUp(page);
  await ensureServerUser(credentials);
  const userId = await getUserIdByEmail(credentials.email);
  await queryServerDb(`update "user" set role = 'admin' where id = ?`, [userId]);
  const grant = await fetch(`${apiOrigin}/api/admin/credits/${userId}/grants`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await emulatorIdToken(credentials)}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ amount: 1, reason: "e2e admin" }),
  });
  if (!grant.ok) throw new Error(`Grant failed: ${grant.status} ${await grant.text()}`);
  await verifyEmail(page, credentials);
  return { ...credentials, userId };
}
