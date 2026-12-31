/* Managed sync on desktop: the same opt-in as web, plus status and "Sync now". */
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { desktopDbPersists } from "@/data-access-layer/app-db/open-desktop-db";
import { goStoreClient } from "@/data-access-layer/app-db/go/store-client";
import { STORE_STATUS_KEY, storeStatusQueryOptions } from "@/modules/sync/store-status";
import { setManagedSync } from "@/data-access-layer/app-db/go/sync-preference";
import { syncScheduleQueryOptions } from "@/modules/sync/next-sync/use-next-sync";
import { useCanSync } from "@/modules/sync/sync-target";
import { useAppDb } from "@repo/app-db/react";
import { APP_SETTINGS_ID } from "@repo/app-db/settings/app-settings-rows";
import { formatLocaleDateTime } from "@repo/utils/date-helpers";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useLiveQuery } from "@tanstack/react-db";
import { eq } from "@tanstack/db";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { SettingsCard } from "./SettingsCard";

function SyncControls() {
  const db = useAppDb();
  const { canSync } = useCanSync();
  const { data: settingsRows } = useLiveQuery(
    (q) => q.from({ row: db.collections.settings }).where(({ row }) => eq(row.id, APP_SETTINGS_ID)),
    [],
  );
  const enabled = settingsRows?.[0]?.syncEnabled ?? false;
  const status = useQuery(storeStatusQueryOptions);
  // The server's last sync preflight answer (cached in Go; this never asks the server).
  const { paused, resumes } = useQuery(syncScheduleQueryOptions).data ?? {};
  const toggle = useMutation({
    mutationFn: (next: boolean) => setManagedSync({ db, client: goStoreClient, enabled: next }),
    onError(err: unknown) {
      toast.error("Could not change sync", { description: unwrapUnknownError(err).message });
    },
    meta: { invalidates: [STORE_STATUS_KEY] },
  });
  const syncNow = useMutation({
    mutationFn: () => goStoreClient.syncNow(),
    onSuccess(summary) {
      if (summary.errors?.length) {
        toast.error("Sync finished with errors", { description: summary.errors[0] });
        return;
      }
      toast.success("Synced", {
        description: `${summary.pushed} sent, ${summary.pulled} received`,
      });
    },
    onError(err: unknown) {
      toast.error("Sync failed", { description: unwrapUnknownError(err).message });
    },
    meta: { invalidates: [STORE_STATUS_KEY] },
  });

  const lastSync = status.data?.lastSyncAt ? formatLocaleDateTime(status.data.lastSyncAt) : "never";
  return (
    <div className="flex flex-col gap-3" data-test="desktop-sync-card">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="desktop-managed-sync">Managed sync</Label>
        <Switch
          id="desktop-managed-sync"
          checked={enabled}
          disabled={toggle.isPending}
          onCheckedChange={(next) => toggle.mutate(next)}
          data-test="desktop-sync-toggle"
        />
      </div>
      <p className="text-sm text-base-content/70" data-test="desktop-sync-status">
        {canSync ? null : "Sign in to sync. "}
        {status.data
          ? `${status.data.pendingCount} change(s) waiting · last sync ${lastSync}`
          : null}
        {status.data?.lastError ? ` · ${status.data.lastError}` : null}
      </p>
      {paused ? (
        <p
          role="status"
          className="rounded-box border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
          data-test="desktop-sync-paused"
        >
          Sync is paused. {paused} Your changes stay on this computer and upload once sync is
          allowed.
        </p>
      ) : null}
      {resumes ? (
        <p className="text-sm text-base-content/70" data-test="desktop-resume-usage">
          {resumes.used} of {resumes.limit} résumés synced.
          {resumes.used >= resumes.limit
            ? " Résumé limit reached. New ones stay on this computer until you delete a résumé or upgrade for more."
            : null}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={!canSync || !enabled || syncNow.isPending}
          onClick={() => syncNow.mutate()}
          data-test="desktop-sync-now"
        >
          <RefreshCw className="size-3.5" aria-hidden />
          {syncNow.isPending ? "Syncing…" : "Sync now"}
        </Button>
        <Button asChild variant="ghost" size="sm" data-test="desktop-sync-events-link">
          <Link to="/events">View sync events</Link>
        </Button>
      </div>
    </div>
  );
}

export function SyncCard() {
  return (
    <SettingsCard
      title="Sync"
      description="Keep this device and the web app in step through your account. Off by default."
      id="sync"
    >
      {desktopDbPersists() ? (
        <SyncControls />
      ) : (
        <p className="text-sm text-base-content/70">Sync needs the desktop app.</p>
      )}
    </SettingsCard>
  );
}
