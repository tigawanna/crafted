import { desktopAuthCodeZod } from "@repo/db/postgres/zod";
import {
  desktopCodeChallengeSchema as codeChallenge,
  desktopCodeVerifierSchema as codeVerifier,
  desktopHandoffCodeSchema,
  desktopRedirectUriSchema as redirectUri,
} from "@repo/isomorphic/auth/desktop-handoff";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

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
  code: desktopHandoffCodeSchema,
  codeVerifier,
  redirectUri,
});
export class RedeemDesktopCodeDto extends createZodDto(redeemDesktopCode) {}

const desktopTokenResponse = z.object({ customToken: z.string() });
export class DesktopTokenResponseDto extends createZodDto(desktopTokenResponse) {}
