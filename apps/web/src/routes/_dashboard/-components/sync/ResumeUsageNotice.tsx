/* How many résumés the plan keeps on the server, and what happens when it is full. */
import { useSyncAccess } from "@/modules/sync/client/access/use-sync-access";

export function ResumeUsageNotice() {
  const usage = useSyncAccess()?.resumes;
  if (!usage) return null;
  return (
    <div className="flex flex-col gap-1 text-sm" data-test="resume-usage">
      <span className="font-medium">
        {usage.used} of {usage.limit} résumés synced
      </span>
      {usage.used >= usage.limit ? (
        <span className="text-muted-foreground" role="status" data-test="resume-limit-reached">
          Résumé limit reached. New ones stay on this device until you delete a résumé or upgrade
          for more.
        </span>
      ) : null}
    </div>
  );
}
