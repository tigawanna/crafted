import { createZodDto } from "nestjs-zod";
import { z } from "zod";

/** Why a user may not sync. `null` when `allowed` is true. */
export const syncAccessReason = z.enum([
  "EMAIL_UNVERIFIED",
  "PREMIUM_REQUIRED",
  "CREDITS_OVERDRAWN",
]);
export type SyncAccessReason = z.infer<typeof syncAccessReason>;

const syncAccess = z.object({
  allowed: z.boolean(),
  reason: syncAccessReason.nullable(),
});
export type SyncAccess = z.infer<typeof syncAccess>;

export class SyncAccessDto extends createZodDto(syncAccess) {}
