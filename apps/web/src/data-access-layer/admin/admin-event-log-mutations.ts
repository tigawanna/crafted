import { adminEventLogControllerSquash } from "@/services/nest/client";

export function squashEventLog({
  userId,
  retentionMs,
  dryRun,
}: {
  userId?: string;
  retentionMs?: number;
  dryRun?: boolean;
}) {
  return adminEventLogControllerSquash({
    body: { userId, retentionMs, dryRun },
  });
}
