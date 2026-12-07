import { BadRequestException, ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { authIdentity } from "@repo/db/postgres/schema/auth-access-schema";
import { user } from "@repo/db/postgres/schema/auth-schema";
import { desktopAuthCode } from "@repo/db/postgres/schema/desktop-auth-schema";
import { and, eq, lt } from "drizzle-orm";
import type { AppEnv } from "../../config/env.schema.js";
import { DRIZZLE, type DrizzleDB } from "../../database/database.module.js";
import { FirebaseAdminService } from "../firebase/firebase-admin.service.js";
import { DESKTOP_CODE_TTL_MS } from "./desktop-handoff.constants.js";
import type { CreateDesktopCodeDto, RedeemDesktopCodeDto } from "./desktop-handoff.dto.js";
import { hashHandoffCode, newHandoffCode, verifyPkce } from "./pkce.js";
import { isAllowedDesktopRedirect } from "./redirect-uri.js";

/**
 * PKCE handoff from a signed-in browser session to the desktop app.
 * Works the same behind API Gateway and against Nest directly: minting reads
 * the caller from the shared resolver, redeeming needs no caller at all.
 */
@Injectable()
export class DesktopHandoffService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDB,
    private readonly config: ConfigService<AppEnv, true>,
    private readonly firebase: FirebaseAdminService,
  ) {}

  async createCode({ userId, body }: { userId: string; body: CreateDesktopCodeDto }) {
    const nodeEnv = this.config.get("NODE_ENV", { infer: true });
    if (!isAllowedDesktopRedirect({ value: body.redirectUri, nodeEnv })) {
      throw new BadRequestException({
        message: "Redirect URI is not an allowed desktop callback",
        code: "REDIRECT_NOT_ALLOWED",
      });
    }
    const subject = await this.firebaseSubject({ userId });
    if (!subject) {
      throw new ForbiddenException({
        message: "Desktop sign-in needs a Firebase account",
        code: "NO_FIREBASE_IDENTITY",
      });
    }

    const code = newHandoffCode();
    const expiresAt = new Date(Date.now() + DESKTOP_CODE_TTL_MS);
    await this.db.transaction(async (tx) => {
      // Keep the table bounded: drop this user's abandoned codes on each mint.
      await tx
        .delete(desktopAuthCode)
        .where(and(eq(desktopAuthCode.userId, userId), lt(desktopAuthCode.expiresAt, new Date())));
      await tx.insert(desktopAuthCode).values({
        codeHash: hashHandoffCode({ code }),
        userId,
        codeChallenge: body.codeChallenge,
        redirectUri: body.redirectUri,
        expiresAt,
      });
    });
    return { code, expiresAt: expiresAt.toISOString() };
  }

  /** Consumes the code on every attempt, valid or not, so it cannot be retried. */
  async redeem({ body }: { body: RedeemDesktopCodeDto }) {
    const [row] = await this.db
      .delete(desktopAuthCode)
      .where(eq(desktopAuthCode.codeHash, hashHandoffCode({ code: body.code })))
      .returning();
    if (
      !row ||
      row.expiresAt.getTime() <= Date.now() ||
      row.redirectUri !== body.redirectUri ||
      !verifyPkce({ verifier: body.codeVerifier, challenge: row.codeChallenge })
    ) {
      throw invalidGrant();
    }

    const [account] = await this.db
      .select({ banned: user.banned, subject: authIdentity.subject })
      .from(user)
      .innerJoin(
        authIdentity,
        and(eq(authIdentity.userId, user.id), eq(authIdentity.provider, "firebase")),
      )
      .where(eq(user.id, row.userId))
      .limit(1);
    if (!account) throw invalidGrant();
    if (account.banned) throw new ForbiddenException("Account is banned");

    const customToken = await this.firebase.createCustomToken({ uid: account.subject });
    return { customToken };
  }

  private async firebaseSubject({ userId }: { userId: string }) {
    const [identity] = await this.db
      .select({ subject: authIdentity.subject })
      .from(authIdentity)
      .where(and(eq(authIdentity.userId, userId), eq(authIdentity.provider, "firebase")))
      .limit(1);
    return identity?.subject ?? null;
  }
}

/** One answer for every redeem failure, so callers learn nothing about which check failed. */
function invalidGrant() {
  return new BadRequestException({
    message: "Desktop sign-in code is invalid or expired",
    code: "INVALID_GRANT",
  });
}
