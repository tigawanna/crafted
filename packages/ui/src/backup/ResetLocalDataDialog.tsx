/* Confirms wiping the local library: the person types "reset" before it runs.
   The reset writes no events, so the account is never asked to delete anything. */
import { clearLocalData, countLocalData } from "@repo/app-db/backup/clear-local-data";
import { useAppDb } from "@repo/app-db/react";
import { unwrapUnknownError } from "@repo/utils/errors";
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "../ui/alert-dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

const CONFIRM_WORD = "reset";

export function ResetLocalDataDialog({ scope, disabled }: { scope: string; disabled?: boolean }) {
  const db = useAppDb();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [rowCount, setRowCount] = useState(0);
  const [pending, setPending] = useState(false);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    setTyped("");
    if (next) setRowCount(countLocalData(db));
  }

  async function handleReset() {
    setPending(true);
    try {
      const stats = await clearLocalData(db);
      const discarded =
        stats.discardedPending > 0 ? `, dropped ${stats.discardedPending} unsent change(s)` : "";
      toast.success("Local data cleared", {
        description: `Removed ${stats.removed} rows from ${scope}${discarded}. Nothing was sent to your account.`,
      });
      handleOpenChange(false);
    } catch (err: unknown) {
      toast.error("Reset failed", { description: unwrapUnknownError(err).message });
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          data-test="local-data-reset-btn"
        >
          Reset
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive/10 text-destructive">
            <RotateCcw />
          </AlertDialogMedia>
          <AlertDialogTitle>Reset local data?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes {rowCount} {rowCount === 1 ? "row" : "rows"} from {scope}: résumés, jobs,
            cover letters, answers, skills and chats, plus the sync queues. Your settings stay.
            Nothing is deleted from your account: with sync on, the next sync downloads your
            account&apos;s copy again. Changes not yet synced are lost, so download a backup first
            if you may want them.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <label className="flex flex-col gap-2 text-sm">
          <span className="text-muted-foreground">
            Type <span className="text-foreground font-mono font-medium">{CONFIRM_WORD}</span> to
            confirm
          </span>
          <Input
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            data-test="local-data-reset-input"
          />
        </label>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={typed.trim().toLowerCase() !== CONFIRM_WORD || pending}
            onClick={() => void handleReset()}
            data-test="local-data-reset-confirm"
          >
            {pending ? "Resetting…" : "Reset this device"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
