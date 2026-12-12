/* "Clear outbox" / "Clear inbox" on the events pages: asks first, then runs the
   host's clear and reports how many events went. */
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { unwrapUnknownError } from "@repo/utils/errors";
import { Eraser } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type ClearQueueButtonProps = {
  /** "outbox" or "inbox": used in the labels and data-test ids. */
  queue: string;
  description: string;
  /** Runs the clear and returns how many events were removed. */
  onClear: () => Promise<number>;
  disabled?: boolean;
};

export function ClearQueueButton({ queue, description, onClear, disabled }: ClearQueueButtonProps) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function handleClear() {
    setPending(true);
    try {
      const cleared = await onClear();
      toast.success(
        cleared > 0 ? `Cleared ${cleared} event(s) from the ${queue}` : "Nothing to clear",
      );
      setOpen(false);
    } catch (err: unknown) {
      toast.error(`Could not clear the ${queue}`, { description: unwrapUnknownError(err).message });
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
          disabled={disabled || pending}
          data-test={`${queue}-clear-btn`}
        >
          <Eraser className="size-4" />
          Clear {queue}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent data-test={`${queue}-clear-dialog`}>
        <AlertDialogHeader>
          <AlertDialogTitle>Clear the {queue}?</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
            onClick={() => void handleClear()}
            data-test={`${queue}-clear-confirm`}
          >
            {pending ? <Spinner className="size-4" /> : null}
            Clear {queue}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
