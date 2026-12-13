import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { user } from "@repo/db/postgres/schema/auth-schema";
import { creditLedger, creditWallet } from "@repo/db/postgres/schema/credits-schema";
import { eq } from "drizzle-orm";
import request from "supertest";
import { onTestFinished } from "vitest";
import type { App } from "supertest/types.js";
import { EntitlementsService } from "../../src/auth/entitlements/entitlements.service.js";
import { validateEnv } from "../../src/config/env.schema.js";
import { periodKeyOf } from "../../src/credits/period.js";
import type { DrizzleDB } from "../../src/database/database.module.js";
import { SyncAccessService } from "../../src/sync/access/sync-access.service.js";
import { createTestApp } from "../support/create-test-app.js";
import { personas } from "../support/personas.js";

describe("sync access preflight", () => {
  let app: INestApplication<App>;
  let db: DrizzleDB;
  let closeDatabase: () => Promise<void>;

  const event = () => ({
    eventId: crypto.randomUUID(),
    collectionId: "resume",
    type: "insert",
    key: crypto.randomUUID(),
    payload: { id: "access-resume", name: "Access" },
    previous: null,
    txId: crypto.randomUUID(),
    clientId: "access-test",
    schemaVersion: 1,
    timestamp: Date.now(),
  });

  beforeAll(async () => {
    const started = await createTestApp();
    app = started.app;
    db = started.db;
    closeDatabase = started.close;
  });

  afterAll(async () => {
    await app.close();
    await closeDatabase();
  });

  it("allows a premium member", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/sync/access")
      .set("x-mock-user", personas.member.id)
      .expect(200);
    expect(res.body).toEqual({ allowed: true, reason: null });
  });

  it("refuses a free user on the preflight and on push, without uploading", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/sync/access")
      .set("x-mock-user", personas.noRole.id)
      .expect(200);
    expect(res.body).toEqual({ allowed: false, reason: "PREMIUM_REQUIRED" });

    const pushed = await request(app.getHttpServer())
      .post("/api/sync/events")
      .set("x-mock-user", personas.noRole.id)
      .send([event()])
      .expect(403);
    expect(pushed.body.code).toBe("PREMIUM_REQUIRED");
  });

  it("refuses an unverified email first", async () => {
    await db.update(user).set({ emailVerified: false }).where(eq(user.id, personas.admin.id));
    try {
      const res = await request(app.getHttpServer())
        .get("/api/sync/access")
        .set("x-mock-user", personas.admin.id)
        .expect(200);
      expect(res.body).toEqual({ allowed: false, reason: "EMAIL_UNVERIFIED" });
    } finally {
      await db.update(user).set({ emailVerified: true }).where(eq(user.id, personas.admin.id));
    }
  });

  it("refuses an overdrawn month only while credits are on", async () => {
    const now = new Date();
    const userId = personas.memberWaitlisted.id;
    await db
      .insert(creditWallet)
      .values({
        userId,
        monthlyBalance: 0,
        bonusBalance: 0,
        monthlyPeriodKey: periodKeyOf({ date: now }),
      })
      .onConflictDoUpdate({
        target: creditWallet.userId,
        set: { monthlyBalance: 0, bonusBalance: 0, monthlyPeriodKey: periodKeyOf({ date: now }) },
      });
    // ConfigService.get also falls back to process.env, which loads CREDITS_ENABLED
    // from apps/nest/.env; clear it for this test so each config says what it holds.
    const saved = process.env.CREDITS_ENABLED;
    delete process.env.CREDITS_ENABLED;
    onTestFinished(() => {
      if (saved !== undefined) process.env.CREDITS_ENABLED = saved;
    });
    const service = (creditsEnabled: boolean) =>
      new SyncAccessService(
        db,
        new EntitlementsService(db),
        new ConfigService(
          validateEnv({
            source: {
              ...process.env,
              NODE_ENV: "test",
              FIREBASE_PROJECT_ID: "test-firebase",
              ...(creditsEnabled ? { CREDITS_ENABLED: "true" } : {}),
            },
          }),
        ),
      );

    // Zero balance alone is not overdrawn: nothing was charged past it yet.
    expect(await service(true).check({ userId, emailVerified: true, now })).toEqual({
      allowed: true,
      reason: null,
    });

    await db.insert(creditLedger).values({
      userId,
      bucket: "monthly",
      type: "resume_overdraft",
      amount: 0,
      idempotencyKey: `resume:access-overdraft-${crypto.randomUUID()}`,
      resumeId: "access-overdraft",
      reason: "overdraft",
    });
    expect(await service(true).check({ userId, emailVerified: true, now })).toEqual({
      allowed: false,
      reason: "CREDITS_OVERDRAWN",
    });
    expect(await service(false).check({ userId, emailVerified: true, now })).toEqual({
      allowed: true,
      reason: null,
    });

    // A bonus top-up clears it.
    await db.update(creditWallet).set({ bonusBalance: 5 }).where(eq(creditWallet.userId, userId));
    expect(await service(true).check({ userId, emailVerified: true, now })).toEqual({
      allowed: true,
      reason: null,
    });
  });
});
