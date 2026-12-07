import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ZodSerializerDto } from "nestjs-zod";
import { CurrentUser, Public } from "../helpers/auth.decorators.js";
import type { UserWithRole } from "../helpers/utils.js";
import { DESKTOP_CODE_RATE_LIMIT, DESKTOP_TOKEN_RATE_LIMIT } from "./desktop-handoff.constants.js";
import {
  CreateDesktopCodeDto,
  DesktopCodeResponseDto,
  DesktopTokenResponseDto,
  RedeemDesktopCodeDto,
} from "./desktop-handoff.dto.js";
import { DesktopHandoffService } from "./desktop-handoff.service.js";

@ApiTags("auth")
@Controller("auth/desktop")
export class DesktopHandoffController {
  constructor(private readonly handoff: DesktopHandoffService) {}

  @Post("code")
  @HttpCode(200)
  @ApiBearerAuth()
  @Throttle({
    default: { limit: DESKTOP_CODE_RATE_LIMIT.limit, ttl: DESKTOP_CODE_RATE_LIMIT.ttlMs },
  })
  @ApiOperation({ summary: "Mint a single-use desktop sign-in code for the caller (PKCE)" })
  @ApiOkResponse({ type: DesktopCodeResponseDto })
  @ApiBadRequestResponse({ description: "Redirect URI is not an allowed desktop callback" })
  @ZodSerializerDto(DesktopCodeResponseDto)
  createCode(@CurrentUser() current: UserWithRole, @Body() body: CreateDesktopCodeDto) {
    return this.handoff.createCode({ userId: current.id, body });
  }

  @Post("token")
  @Public()
  @HttpCode(200)
  @Throttle({
    default: { limit: DESKTOP_TOKEN_RATE_LIMIT.limit, ttl: DESKTOP_TOKEN_RATE_LIMIT.ttlMs },
  })
  @ApiOperation({ summary: "Redeem a desktop sign-in code for a Firebase custom token" })
  @ApiOkResponse({ type: DesktopTokenResponseDto })
  @ApiBadRequestResponse({ description: "Code is invalid, expired, reused, or fails PKCE" })
  @ZodSerializerDto(DesktopTokenResponseDto)
  redeem(@Body() body: RedeemDesktopCodeDto) {
    return this.handoff.redeem({ body });
  }
}
