/* Confirms moving the library to another sync server and says what happens. */
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export type PendingSwitch = {
  url: string;
  token: string;
  keepToken: boolean;
  forwardAuth: boolean;
};

export function SwitchServerDialog({
  pending,
  busy,
  onCancel,
  onConfirm,
}: {
  pending: PendingSwitch | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (next: PendingSwitch) => void;
}) {
  const destination = pending?.url ? pending.url : "the Cravfted server";
  return (
    <AlertDialog
      open={pending !== null}
      onOpenChange={(open) => {
        if (!open && !busy) onCancel();
      }}
    >
      <AlertDialogContent data-test="desktop-sync-server-confirm">
        <AlertDialogHeader>
          <AlertDialogTitle>Move your library to {destination}?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="flex flex-col gap-2">
              <p>
                Your library is saved to a backup file first. Then this device starts fresh with the
                new server and uploads every row on the next sync, followed by anything that server
                already holds.
              </p>
              <p>
                Nothing is deleted from the server you are leaving; other devices still syncing
                there keep working. Changes not synced yet move with the library.
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <Button
            type="button"
            disabled={busy || pending === null}
            onClick={() => {
              if (pending) onConfirm(pending);
            }}
            data-test="desktop-sync-server-confirm-btn"
          >
            {busy ? <Spinner className="size-4" /> : null}
            Move library
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
