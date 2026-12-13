import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { creditLedger, creditWallet } from "@repo/db/postgres/schema/credits-schema";
import { and, eq, gte } from "drizzle-orm";
import { EntitlementsService } from "../../auth/entitlements/entitlements.service.js";
import type { AppEnv } from "../../config/env.schema.js";
import { periodKeyOf } from "../../credits/period.js";
import { DRIZZLE, type DrizzleDB } from "../../database/database.module.js";
import type { SyncAccess } from "./sync-access.dto.js";

/**
 * Who may push to managed sync. Answered by `GET /api/sync/access` (the
 * clients' preflight, so a refused user never uploads a batch) and enforced
 * again on push and compaction, since clients can skip the preflight.
 *
 * Rule: verified email, an active premium entitlement, and not overdrawn.
 * Balances never go below zero; an overdraft is a zero-amount ledger row
 * written when a résumé lands with no credits. "Overdrawn" means credits are
 * on, this month's balance is used up, and an overdraft was recorded this
 * month. Next month's grant (or a bonus) clears it. Reads only; never
 * allocates, so the preflight stays cheap.
 */
@Injectable()
export class SyncAccessService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDB,
    private readonly entitlements: EntitlementsService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  async check({
    userId,
    emailVerified,
    now = new Date(),
  }: {
    userId: string;
    emailVerified: boolean;
    now?: Date;
  }): Promise<SyncAccess> {
    if (!emailVerified) return { allowed: false, reason: "EMAIL_UNVERIFIED" };
    if (!(await this.entitlements.hasPremium({ userId, now }))) {
      return { allowed: false, reason: "PREMIUM_REQUIRED" };
    }
    if (await this.isOverdrawn({ userId, now })) {
      return { allowed: false, reason: "CREDITS_OVERDRAWN" };
    }
    return { allowed: true, reason: null };
  }

  private async isOverdrawn({ userId, now }: { userId: string; now: Date }) {
    if (this.config.get("CREDITS_ENABLED", { infer: true }) !== "true") return false;
    const [wallet] = await this.db
      .select({
        monthly: creditWallet.monthlyBalance,
        bonus: creditWallet.bonusBalance,
        period: creditWallet.monthlyPeriodKey,
      })
      .from(creditWallet)
      .where(eq(creditWallet.userId, userId))
      .limit(1);
    // No wallet yet, or last month's: the next allocation grants this month's credits.
    if (!wallet || wallet.period !== periodKeyOf({ date: now })) return false;
    if (wallet.monthly + wallet.bonus > 0) return false;
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [overdraft] = await this.db
      .select({ id: creditLedger.id })
      .from(creditLedger)
      .where(
        and(
          eq(creditLedger.userId, userId),
          eq(creditLedger.type, "resume_overdraft"),
          gte(creditLedger.createdAt, monthStart),
        ),
      )
      .limit(1);
    return Boolean(overdraft);
  }
}
