import { relations } from "drizzle-orm";
import { index, pgTable, text } from "drizzle-orm/pg-core";
import { user } from "./auth-schema.ts";
import { timestamptz } from "./resume/shared-columns.ts";

/**
 * Single-use desktop sign-in codes (PKCE handoff). The web app mints one for a
 * signed-in user; the desktop app redeems it with the PKCE verifier for a
 * Firebase custom token. Only the SHA-256 of the code is stored.
 */
export const desktopAuthCode = pgTable(
  "desktop_auth_code",
  {
    codeHash: text("code_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** base64url(SHA-256(code_verifier)), RFC 7636 S256. */
    codeChallenge: text("code_challenge").notNull(),
    redirectUri: text("redirect_uri").notNull(),
    expiresAt: timestamptz("expires_at").notNull(),
    createdAt: timestamptz("created_at").defaultNow().notNull(),
  },
  (table) => [index("desktop_auth_code_expires_idx").on(table.expiresAt)],
);

export const desktopAuthCodeRelations = relations(desktopAuthCode, ({ one }) => ({
  user: one(user, { fields: [desktopAuthCode.userId], references: [user.id] }),
}));
