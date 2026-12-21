/* Which server this device syncs with: Cravfted's, or the user's own one that
   speaks the same /api/sync/events contract. Switching moves the library: Go
   saves a backup file, resets the replica quietly and re-uploads every row. */
import { Button } from "@/components/ui/button";
import { desktopDbPersists } from "@/data-access-layer/app-db/open-desktop-db";
import { goStoreClient } from "@/data-access-layer/app-db/go/store-client";
import { STORE_STATUS_KEY } from "@/modules/sync/store-status";
import { SYNC_TARGET_KEY, syncTargetQueryOptions } from "@/modules/sync/sync-target";
import type { SyncTargetInfo } from "../../../../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/store/models";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Cloud, Server } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { SettingsCard } from "../SettingsCard";
import { CustomServerForm } from "./CustomServerForm";
import { ServerOption } from "./ServerOption";
import { SwitchServerDialog, type PendingSwitch } from "./SwitchServerDialog";

type Mode = "cloud" | "custom";

function SyncServerForm() {
  const { data: target } = useQuery(syncTargetQueryOptions);
  if (!target) return null;
  // key: a new saved URL remounts the form, so its defaults follow the target.
  return <SyncServerFormBody key={target.url} target={target} />;
}

function SyncServerFormBody({ target }: { target: SyncTargetInfo }) {
  const [pending, setPending] = useState<PendingSwitch | null>(null);
  // Which option is open. Starts on the server in use; picking the other one
  // only previews it until the user confirms.
  const [mode, setMode] = useState<Mode>(target.custom ? "custom" : "cloud");
  const active: Mode = target.custom ? "custom" : "cloud";

  const save = useMutation({
    mutationFn: (next: PendingSwitch) => goStoreClient.setSyncTarget(next),
    onSuccess(result, next) {
      setPending(null);
      if (result.uploaded === 0) {
        toast.success(next.url ? "Sync server saved" : "Back on Cravfted cloud");
        return;
      }
      toast.success("Sync server changed", {
        description: `${result.uploaded} rows will upload on the next sync. Backup: ${result.backupPath}`,
      });
    },
    onError(err: unknown) {
      toast.error("Could not change the sync server", {
        description: unwrapUnknownError(err).message,
      });
    },
    meta: { invalidates: [SYNC_TARGET_KEY, STORE_STATUS_KEY] },
  });

  return (
    <div className="flex flex-col gap-4" data-test="desktop-sync-server">
      <div role="radiogroup" aria-label="Sync server" className="grid gap-3 sm:grid-cols-2">
        <ServerOption
          selected={mode === "cloud"}
          active={active === "cloud"}
          icon={<Cloud className="size-4" aria-hidden />}
          title="Cravfted cloud"
          tag="Default"
          description="Managed for you. Works with your Cravfted sign-in, nothing to set up."
          url={target.defaultUrl || undefined}
          onSelect={() => setMode("cloud")}
        />
        <ServerOption
          selected={mode === "custom"}
          active={active === "custom"}
          icon={<Server className="size-4" aria-hidden />}
          title="Your own server"
          description="Self-hosted, speaking the same sync contract. Your data stays where you put it."
          url={target.custom ? target.url : undefined}
          onSelect={() => setMode("custom")}
          data-test="desktop-sync-server-current"
        />
      </div>

      {mode === "cloud" && active === "custom" ? (
        <div className="flex flex-col gap-3 rounded-lg border border-dashed border-border p-4">
          <p className="text-sm text-base-content/70">
            Switching back moves this library to Cravfted cloud. A backup is saved first, then every
            row uploads on the next sync.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={save.isPending}
              onClick={() =>
                setPending({ url: "", token: "", keepToken: false, forwardAuth: false })
              }
              data-test="desktop-sync-server-official"
            >
              Use Cravfted cloud
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setMode("custom")}>
              Keep my server
            </Button>
          </div>
        </div>
      ) : null}

      {mode === "custom" ? (
        <CustomServerForm
          target={target}
          saving={save.isPending}
          onSubmit={(next) => {
            // Same server, new token: nothing moves, so no confirmation needed.
            if (next.url === target.url) save.mutate(next);
            else setPending(next);
          }}
          onCancel={() => setMode("cloud")}
        />
      ) : null}

      <SwitchServerDialog
        pending={pending}
        busy={save.isPending}
        onCancel={() => setPending(null)}
        onConfirm={(next) => save.mutate(next)}
      />
    </div>
  );
}

export function SyncServerCard() {
  return (
    <SettingsCard
      title="Sync server"
      description="Sync with Cravfted, or with your own server that speaks the same sync contract."
      id="sync-server"
    >
      {desktopDbPersists() ? (
        <SyncServerForm />
      ) : (
        <p className="text-sm text-base-content/70">
          Choosing a sync server needs the desktop app.
        </p>
      )}
    </SettingsCard>
  );
}
