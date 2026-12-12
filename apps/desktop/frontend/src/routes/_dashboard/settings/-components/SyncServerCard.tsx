/* Which server this device syncs with: Cravfted's, or the user's own one that
   speaks the same /api/sync/events contract. Switching moves the library: Go
   saves a backup file, resets the replica quietly and re-uploads every row. */
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { desktopDbPersists } from "@/data-access-layer/app-db/open-desktop-db";
import { goStoreClient } from "@/data-access-layer/app-db/go/store-client";
import { STORE_STATUS_KEY } from "@/modules/sync/store-status";
import { SYNC_TARGET_KEY, syncTargetQueryOptions } from "@/modules/sync/sync-target";
import type { SyncTargetInfo } from "../../../../../bindings/github.com/tigawanna/crafted/apps/desktop/store/models";
import { useAppForm } from "@repo/libs/tanstack/form";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { SettingsCard } from "./SettingsCard";
import { SwitchServerDialog, type PendingSwitch } from "./SwitchServerDialog";
import { syncServerUrlError } from "./sync-server-url";

function SyncServerForm() {
  const { data: target } = useQuery(syncTargetQueryOptions);
  if (!target) return null;
  // key: a new saved URL remounts the form, so its defaults follow the target.
  return <SyncServerFormBody key={target.url} target={target} />;
}

function SyncServerFormBody({ target }: { target: SyncTargetInfo }) {
  const [pending, setPending] = useState<PendingSwitch | null>(null);
  const save = useMutation({
    mutationFn: (next: PendingSwitch) => goStoreClient.setSyncTarget(next),
    onSuccess(result, next) {
      setPending(null);
      if (result.uploaded === 0) {
        toast.success(next.url ? "Sync server saved" : "Back on the Cravfted server");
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

  const form = useAppForm({
    defaultValues: { url: target.url, token: "", forwardAuth: target.forwardAuth },
    onSubmit: ({ value }) => {
      const next = {
        url: value.url.trim(),
        token: value.forwardAuth ? "" : value.token,
        keepToken: !value.forwardAuth && value.token === "",
        forwardAuth: value.forwardAuth,
      };
      // Same server, new token: nothing moves, so no confirmation needed.
      if (next.url === target.url) save.mutate(next);
      else setPending(next);
    },
  });

  return (
    <div className="flex flex-col gap-4" data-test="desktop-sync-server">
      <p className="flex flex-wrap items-center gap-2 text-sm">
        Syncing with
        {target.custom ? (
          <Badge variant="outline" className="font-mono" data-test="desktop-sync-server-current">
            {target.url}
          </Badge>
        ) : (
          <Badge variant="secondary">the Cravfted server</Badge>
        )}
      </p>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <form.AppField
          name="url"
          validators={{ onSubmit: ({ value }) => syncServerUrlError({ value }) }}
        >
          {(field) => (
            <field.TextField
              label="Events URL"
              description="The full endpoint, e.g. https://sync.example.com/api/sync/events. It must accept POST (push) and GET ?since= (pull)."
              placeholder="https://sync.example.com/api/sync/events"
              autoComplete="off"
              spellCheck={false}
            />
          )}
        </form.AppField>
        <form.AppField name="forwardAuth">
          {(field) => (
            <field.CheckboxField
              label="Send my Cravfted sign-in to this server"
              description="Forwards your current sign-in token instead of an access token, so syncing needs you signed in. Only for a server you trust: while it is valid (about an hour), that token also works against your Cravfted account."
              data-test="desktop-sync-server-forward-auth"
            />
          )}
        </form.AppField>
        {/* Subscribe re-renders just this part when the checkbox flips. */}
        <form.Subscribe selector={(state) => state.values.forwardAuth}>
          {(forwardAuth) =>
            forwardAuth ? null : (
              <form.AppField name="token">
                {(field) => (
                  <field.PasswordField
                    label="Access token (optional)"
                    description="Sent as Authorization: Bearer. Kept in your OS keychain; your Cravfted sign-in is not sent to this server."
                    placeholder={target.hasToken ? "Saved. Leave blank to keep it" : "None"}
                    autoComplete="off"
                  />
                )}
              </form.AppField>
            )
          }
        </form.Subscribe>
        <div className="flex flex-wrap gap-2">
          {/* SubmitButton reads the form from context, which AppForm provides. */}
          <form.AppForm>
            <form.SubmitButton
              size="sm"
              disabled={save.isPending}
              data-test="desktop-sync-server-save"
            >
              Use this server
            </form.SubmitButton>
          </form.AppForm>
          {target.custom ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={save.isPending}
              onClick={() =>
                setPending({ url: "", token: "", keepToken: false, forwardAuth: false })
              }
              data-test="desktop-sync-server-official"
            >
              Use the Cravfted server
            </Button>
          ) : null}
        </div>
      </form>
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
      eyebrow="Data"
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
