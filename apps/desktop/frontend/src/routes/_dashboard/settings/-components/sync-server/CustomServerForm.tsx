/* The "Your own server" form: events URL, then how the server authenticates you. */
import { Button } from "@/components/ui/button";
import type { SyncTargetInfo } from "../../../../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/store/models";
import { useAppForm } from "@repo/libs/tanstack/form";
import { KeyRound, Server, ShieldAlert, UserCheck } from "lucide-react";
import { AuthChoice, FormStep } from "./form-parts";
import type { PendingSwitch } from "./SwitchServerDialog";
import { syncServerUrlError } from "./sync-server-url";

type CustomServerFormProps = {
  target: SyncTargetInfo;
  saving: boolean;
  /** Called with the new target; the card decides whether it needs confirming. */
  onSubmit: (next: PendingSwitch) => void;
  /** Back to the cloud option (shown only while no custom server is saved). */
  onCancel: () => void;
};

export function CustomServerForm({ target, saving, onSubmit, onCancel }: CustomServerFormProps) {
  const form = useAppForm({
    defaultValues: { url: target.url, token: "", forwardAuth: target.forwardAuth },
    onSubmit: ({ value }) => {
      onSubmit({
        url: value.url.trim(),
        token: value.forwardAuth ? "" : value.token,
        keepToken: !value.forwardAuth && value.token === "",
        forwardAuth: value.forwardAuth,
      });
    },
  });

  return (
    <form
      className="overflow-hidden rounded-xl border border-border bg-base-100 shadow-sm"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <header className="flex items-start gap-3 border-b border-border bg-base-200/60 px-5 py-4">
        <Server className="mt-0.5 size-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />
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
                    Only for a server you trust. While it is valid (about an hour), that token also
                    works against your Cravfted account.
                  </span>
                </p>
              ) : (
                <form.AppField name="token">
                  {(field) => (
                    <field.PasswordField
                      label="Token (optional)"
                      description="Sent as Authorization: Bearer and kept in your OS keychain."
                      placeholder={target.hasToken ? "Saved. Leave blank to keep it" : "No token"}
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
            <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
              Cancel
            </Button>
          )}
          {/* SubmitButton reads the form from context, which AppForm provides. */}
          <form.AppForm>
            <form.SubmitButton size="sm" disabled={saving} data-test="desktop-sync-server-save">
              {target.custom ? "Save changes" : "Use this server"}
            </form.SubmitButton>
          </form.AppForm>
        </div>
      </footer>
    </form>
  );
}
