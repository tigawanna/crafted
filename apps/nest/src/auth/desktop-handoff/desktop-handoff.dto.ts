import { desktopAuthCodeZod } from "@repo/db/postgres/zod";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

/** RFC 7636: S256 challenge is 43 base64url chars; verifier is 43–128 unreserved chars. */
const codeChallenge = z.string().regex(/^[A-Za-z0-9_-]{43}$/, "invalid S256 code challenge");
const codeVerifier = z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/, "invalid code verifier");
const redirectUri = z.string().trim().min(1).max(200);

const createDesktopCode = desktopAuthCodeZod.insert
  .pick({ codeChallenge: true, redirectUri: true })
  .extend({ codeChallenge, redirectUri });
export class CreateDesktopCodeDto extends createZodDto(createDesktopCode) {}

const desktopCodeResponse = z.object({
  code: z.string(),
  expiresAt: z.iso.datetime(),
});
export class DesktopCodeResponseDto extends createZodDto(desktopCodeResponse) {}

const redeemDesktopCode = z.object({
  code: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "invalid code"),
  codeVerifier,
  redirectUri,
});
export class RedeemDesktopCodeDto extends createZodDto(redeemDesktopCode) {}

const desktopTokenResponse = z.object({ customToken: z.string() });
export class DesktopTokenResponseDto extends createZodDto(desktopTokenResponse) {}
