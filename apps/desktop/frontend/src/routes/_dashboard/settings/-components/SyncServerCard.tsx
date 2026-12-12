/* Which server this device syncs with: Cravfted's, or the user's own one that
   speaks the same /api/sync/events contract. Switching moves the library: Go
   saves a backup file, resets the replica quietly and re-uploads every row. */
import { Button } from "@/components/ui/button";
import { desktopDbPersists } from "@/data-access-layer/app-db/open-desktop-db";
import { goStoreClient } from "@/data-access-layer/app-db/go/store-client";
import { STORE_STATUS_KEY, storeStatusQueryOptions } from "@/modules/sync/store-status";
import { SYNC_TARGET_KEY, syncTargetQueryOptions } from "@/modules/sync/sync-target";
import type { SyncTargetInfo } from "../../../../../bindings/github.com/tigawanna/crafted/apps/desktop/store/models";
import { useAppForm } from "@repo/libs/tanstack/form";
import { formatLocaleDateTime } from "@repo/utils/date-helpers";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Cloud, KeyRound, Server, ShieldAlert, UserCheck } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { SettingsCard } from "./SettingsCard";
import { SwitchServerDialog, type PendingSwitch } from "./SwitchServerDialog";
import { syncServerUrlError } from "./sync-server-url";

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
        <form
          className="overflow-hidden rounded-xl border border-border bg-base-100 shadow-sm"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <header className="flex items-start gap-3 border-b border-border bg-base-200/60 px-5 py-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary">
              <Server className="size-4" aria-hidden />
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="font-semibold">
                {target.custom ? "Your server" : "Connect your server"}
              </span>
              <span className="text-sm text-base-content/60">
                Any server that speaks the Cravfted sync contract works.
              </span>
            </span>
          </header>

          <div className="flex flex-col gap-6 px-5 py-5">
            <FormStep number={1} title="Endpoint">
              <form.AppField
                name="url"
                validators={{ onSubmit: ({ value }) => syncServerUrlError({ value }) }}
              >
                {(field) => (
                  <field.TextField
                    label="Events URL"
                    description="POST pushes changes, GET ?since= pulls them."
                    placeholder="https://sync.example.com/api/sync/events"
                    autoComplete="off"
                    spellCheck={false}
                    className="[&_input]:h-10 [&_input]:font-mono [&_input]:text-sm"
                  />
                )}
              </form.AppField>
            </FormStep>

            <FormStep number={2} title="Authentication">
              <form.AppField name="forwardAuth">
                {(field) => (
                  <div
                    role="radiogroup"
                    aria-label="How this server authenticates you"
                    className="grid gap-2 sm:grid-cols-2"
                    data-test="desktop-sync-server-forward-auth"
                  >
                    <AuthChoice
                      selected={!field.state.value}
                      icon={<KeyRound className="size-4" aria-hidden />}
                      title="Access token"
                      description="The server's own token. Your Cravfted sign-in stays private."
                      onSelect={() => field.handleChange(false)}
                    />
                    <AuthChoice
                      selected={field.state.value}
                      icon={<UserCheck className="size-4" aria-hidden />}
                      title="Forward my sign-in"
                      description="Sends your Cravfted sign-in. Syncing needs you signed in."
                      onSelect={() => field.handleChange(true)}
                    />
                  </div>
                )}
              </form.AppField>
              {/* Subscribe re-renders just this part when the choice flips. */}
              <form.Subscribe selector={(state) => state.values.forwardAuth}>
                {(forwardAuth) =>
                  forwardAuth ? (
                    <p className="flex gap-2.5 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-sm">
                      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                      <span>
                        Only for a server you trust. While it is valid (about an hour), that token
                        also works against your Cravfted account.
                      </span>
                    </p>
                  ) : (
                    <form.AppField name="token">
                      {(field) => (
                        <field.PasswordField
                          label="Token (optional)"
                          description="Sent as Authorization: Bearer and kept in your OS keychain."
                          placeholder={
                            target.hasToken ? "Saved. Leave blank to keep it" : "No token"
                          }
                          autoComplete="off"
                          className="[&_input]:h-10 [&_input]:font-mono"
                        />
                      )}
                    </form.AppField>
                  )
                }
              </form.Subscribe>
            </FormStep>
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-base-200/40 px-5 py-3">
            <span className="text-xs text-base-content/50">
              {target.custom
                ? "Changes apply on the next sync."
                : "A backup is saved before your library moves."}
            </span>
            <div className="flex gap-2">
              {target.custom ? null : (
                <Button type="button" variant="ghost" size="sm" onClick={() => setMode("cloud")}>
                  Cancel
                </Button>
              )}
              {/* SubmitButton reads the form from context, which AppForm provides. */}
              <form.AppForm>
                <form.SubmitButton
                  size="sm"
                  disabled={save.isPending}
                  data-test="desktop-sync-server-save"
                >
                  {target.custom ? "Save changes" : "Use this server"}
                </form.SubmitButton>
              </form.AppForm>
            </div>
          </footer>
        </form>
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

function FormStep({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="grid grid-cols-[1.5rem_1fr] gap-x-3 gap-y-3">
      <span className="grid size-6 place-items-center rounded-full border border-primary/40 bg-primary/10 text-xs font-semibold text-primary">
        {number}
      </span>
      <h3 className="self-center text-sm font-semibold">{title}</h3>
      <div className="col-start-2 flex flex-col gap-3">{children}</div>
    </section>
  );
}

function AuthChoice({
  selected,
  icon,
  title,
  description,
  onSelect,
}: {
  selected: boolean;
  icon: ReactNode;
  title: string;
  description: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex gap-3 rounded-lg border p-3 text-left transition-colors ${
        selected
          ? "border-primary bg-primary/10"
          : "border-border hover:border-primary/40 hover:bg-base-200"
      }`}
    >
      <span className={`mt-0.5 shrink-0 ${selected ? "text-primary" : "text-base-content/50"}`}>
        {icon}
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-medium">{title}</span>
        <span className="text-xs text-base-content/60">{description}</span>
      </span>
    </button>
  );
}

function ServerOption({
  selected,
  active,
  icon,
  title,
  tag,
  description,
  url,
  onSelect,
  "data-test": dataTest,
}: {
  selected: boolean;
  active: boolean;
  icon: ReactNode;
  title: string;
  tag?: string;
  description: string;
  url?: string;
  onSelect: () => void;
  "data-test"?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      data-test={dataTest}
      className={`group relative flex flex-col gap-2 rounded-xl border-2 p-4 text-left transition-all ${
        selected
          ? "border-primary bg-primary/10 shadow-sm"
          : "border-border hover:border-primary/40 hover:bg-base-200"
      }`}
    >
      <span className="flex items-center gap-2.5">
        <span
          className={`grid size-8 shrink-0 place-items-center rounded-lg transition-colors ${
            selected ? "bg-primary text-primary-content" : "bg-base-200 text-base-content/70"
          }`}
        >
          {icon}
        </span>
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <span className="font-semibold">{title}</span>
          {tag ? (
            <span className="rounded-full bg-base-200 px-2 py-px text-[10px] font-medium uppercase tracking-wide text-base-content/60">
              {tag}
            </span>
          ) : null}
        </span>
        <span
          aria-hidden
          className={`grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors ${
            selected ? "border-primary bg-primary text-primary-content" : "border-border"
          }`}
        >
          {selected ? <Check className="size-3" strokeWidth={3} /> : null}
        </span>
      </span>
      <span className="text-sm text-base-content/70">{description}</span>
      {url ? (
        <span className="truncate font-mono text-xs text-base-content/50" title={url}>
          {url}
        </span>
      ) : null}
      {active ? <ActiveStatus /> : null}
    </button>
  );
}

/** Live health of the server in use, from the store's 5-second status poll. */
function ActiveStatus() {
  const { data: status } = useQuery(storeStatusQueryOptions);
  let tone = "bg-base-content/30";
  let label = "In use · not synced yet";
  if (status?.lastError) {
    tone = "bg-error";
    label = "In use · can't reach it right now";
  } else if (status?.lastSyncAt) {
    tone = "bg-success";
    label = `In use · synced ${formatLocaleDateTime(status.lastSyncAt)}`;
  }
  return (
    <span className="mt-1 flex items-center gap-2 border-t border-border/60 pt-2 text-xs font-medium">
      <span className="relative flex size-2">
        {tone === "bg-success" ? (
          <span
            className={`absolute inline-flex size-full animate-ping rounded-full ${tone} opacity-60`}
          />
        ) : null}
        <span className={`relative inline-flex size-2 rounded-full ${tone}`} />
      </span>
      <span className="text-base-content/80">{label}</span>
    </span>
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
