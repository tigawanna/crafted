import type { INestApplication } from "@nestjs/common";
import { authIdentity } from "@repo/db/postgres/schema/auth-access-schema";
import { user } from "@repo/db/postgres/schema/auth-schema";
import { desktopAuthCode } from "@repo/db/postgres/schema/desktop-auth-schema";
import { eq } from "drizzle-orm";
import request from "supertest";
import type { App } from "supertest/types.js";
import { s256Challenge } from "../../src/auth/desktop-handoff/pkce.js";
import { FirebaseAdminService } from "../../src/auth/firebase/firebase-admin.service.js";
import { GatewayIdentityService } from "../../src/auth/gateway/gateway-identity.service.js";
import type { DrizzleDB } from "../../src/database/database.module.js";
import { createTestApp } from "../support/create-test-app.js";

const direct = { uid: "desktop-direct", email: "desktop-direct@example.com", name: "Direct" };
const viaGateway = { uid: "desktop-gateway", email: "desktop-gateway@example.com", name: "Gw" };

const verifier = "c2VjcmV0LXZlcmlmaWVyLWZvci1kZXNrdG9wLWhhbmRvZmYtdGVzdHM";
const codeChallenge = s256Challenge({ verifier });
const redirectUri = "cravfted://auth/callback";
const loopback = "http://127.0.0.1:49152/auth/callback";

describe("Desktop sign-in handoff", () => {
  let app: INestApplication<App>;
  let db: DrizzleDB;
  let closeDatabase: () => Promise<void>;
  const createCustomToken = vi.fn(async ({ uid }: { uid: string }) => `custom:${uid}`);

  beforeAll(async () => {
    const started = await createTestApp({
      mockAuth: false,
      override: (builder) =>
        builder
          .overrideProvider(FirebaseAdminService)
          .useValue({
            verifyIdToken: async ({ token }: { token: string }) => {
              if (token === "direct") return { ...direct, email_verified: true };
              throw new Error("invalid token");
            },
            createCustomToken,
            setCustomClaims: async () => undefined,
          })
          .overrideProvider(GatewayIdentityService)
          .useValue({
            resolve: async ({ userinfo }: { userinfo?: string }) =>
              userinfo === "gateway-userinfo"
                ? {
                    uid: viaGateway.uid,
                    email: viaGateway.email,
                    displayName: viaGateway.name,
                    emailVerified: true,
                  }
                : null,
          }),
    });
    app = started.app;
    db = started.db;
    closeDatabase = started.close;
  });

  afterAll(async () => {
    await app.close();
    await closeDatabase();
  });

  const http = () => request(app.getHttpServer());
  const mintDirect = (body: Record<string, string> = { codeChallenge, redirectUri }) =>
    http().post("/api/auth/desktop/code").set("Authorization", "Bearer direct").send(body);
  const redeem = (body: Record<string, string>) =>
    http().post("/api/auth/desktop/token").send(body);

  it("works against Nest directly with a Firebase bearer (no Gateway)", async () => {
    const minted = await mintDirect().expect(200);
    expect(minted.body.code).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const token = await redeem({ code: minted.body.code, codeVerifier: verifier, redirectUri });
    expect(token.status).toBe(200);
    expect(token.body).toEqual({ customToken: `custom:${direct.uid}` });
  });

  it("works behind the Gateway with forwarded user info", async () => {
    const minted = await http()
      .post("/api/auth/desktop/code")
      .set("Authorization", "Bearer gateway-google")
      .set("X-Apigateway-Api-Userinfo", "gateway-userinfo")
      .send({ codeChallenge, redirectUri: loopback })
      .expect(200);

    // The public token route ignores Gateway identity, so both topologies redeem the same way.
    await redeem({ code: minted.body.code, codeVerifier: verifier, redirectUri: loopback })
      .set("X-Apigateway-Api-Userinfo", "gateway-userinfo")
      .expect(200, { customToken: `custom:${viaGateway.uid}` });
  });

  it("requires a signed-in caller to mint", async () => {
    await http().post("/api/auth/desktop/code").send({ codeChallenge, redirectUri }).expect(401);
  });

  it("refuses redirects outside the allowlist", async () => {
    const response = await mintDirect({ codeChallenge, redirectUri: "https://evil.example/cb" });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("REDIRECT_NOT_ALLOWED");
  });

  it("consumes the code on a failed attempt and never redeems twice", async () => {
    const wrong = await mintDirect().expect(200);
    await redeem({ code: wrong.body.code, codeVerifier: `${verifier}x`, redirectUri }).expect(400);
    await redeem({ code: wrong.body.code, codeVerifier: verifier, redirectUri }).expect(400);

    const used = await mintDirect().expect(200);
    await redeem({ code: used.body.code, codeVerifier: verifier, redirectUri }).expect(200);
    const again = await redeem({ code: used.body.code, codeVerifier: verifier, redirectUri });
    expect(again.status).toBe(400);
    expect(again.body.code).toBe("INVALID_GRANT");
  });

  it("binds the code to its redirect URI", async () => {
    const minted = await mintDirect().expect(200);
    await redeem({ code: minted.body.code, codeVerifier: verifier, redirectUri: loopback }).expect(
      400,
    );
  });

  it("rejects expired codes", async () => {
    const minted = await mintDirect().expect(200);
    await db.update(desktopAuthCode).set({ expiresAt: new Date(Date.now() - 1_000) });
    await redeem({ code: minted.body.code, codeVerifier: verifier, redirectUri }).expect(400);
  });

  it("stores only a hash of the code", async () => {
    const minted = await mintDirect().expect(200);
    const rows = await db.select().from(desktopAuthCode);
    expect(rows.some((row) => row.codeHash === minted.body.code)).toBe(false);
  });

  it("refuses banned users at redeem time", async () => {
    const minted = await mintDirect().expect(200);
    const [identity] = await db
      .select({ userId: authIdentity.userId })
      .from(authIdentity)
      .where(eq(authIdentity.subject, direct.uid));
    await db.update(user).set({ banned: true }).where(eq(user.id, identity.userId));
    await redeem({ code: minted.body.code, codeVerifier: verifier, redirectUri }).expect(403);
    await db.update(user).set({ banned: false }).where(eq(user.id, identity.userId));
  });

  it("returns 503 CUSTOM_TOKEN_UNAVAILABLE when the server cannot sign tokens", async () => {
    const minted = await mintDirect().expect(200);
    createCustomToken.mockRejectedValueOnce(new Error("Failed to determine service account"));
    const response = await redeem({ code: minted.body.code, codeVerifier: verifier, redirectUri });
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("CUSTOM_TOKEN_UNAVAILABLE");
  });
});
