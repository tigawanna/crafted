import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import type { UserWithRole } from "../../auth/helpers/utils.js";
import { SyncAccessService } from "./sync-access.service.js";

const MESSAGES = {
  EMAIL_UNVERIFIED: "Verified email required to sync",
  PREMIUM_REQUIRED: "Premium access required to sync",
  CREDITS_OVERDRAWN: "Out of credits this month; sync resumes when credits do",
} as const;

/** Refuses sync writes the preflight would refuse. Runs after AppAuthGuard. */
@Injectable()
export class SyncAccessGuard implements CanActivate {
  constructor(private readonly access: SyncAccessService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<{ user?: UserWithRole }>();
    const user = request.user;
    if (!user) return false;
    const { allowed, reason } = await this.access.check({
      userId: user.id,
      emailVerified: user.emailVerified,
    });
    if (allowed || !reason) return true;
    throw new ForbiddenException({ message: MESSAGES[reason], code: reason });
  }
}
