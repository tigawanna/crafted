/* Full detail of one outbox / inbox event: ids, status, last sync error, payload. */
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { unwrapUnknownError } from "@repo/utils/errors";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { SyncStatusBadge, type SyncStatusLabels } from "./event-queue-table";
import { formatEventDate, type SyncEventView } from "./event-view";

type EventPayloadDialogProps = SyncStatusLabels & {
  event: SyncEventView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Omit when the host cannot drop this event (desktop keeps unpushed events). */
  onDelete?: (eventId: string) => Promise<void>;
};

export function EventPayloadDialog({
  event,
  syncedLabel,
  pendingLabel,
  open,
  onOpenChange,
  onDelete,
}: EventPayloadDialogProps) {
  const [pending, setPending] = useState(false);

  async function handleDelete(remove: (eventId: string) => Promise<void>) {
    setPending(true);
    try {
      await remove(event.eventId);
      onOpenChange(false);
      toast.success("Event deleted");
    } catch (err: unknown) {
      toast.error("Failed to delete event", {
        description: unwrapUnknownError(err).message,
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl" data-test="event-payload-dialog">
        <DialogHeader>
          <DialogTitle>Event payload</DialogTitle>
          <DialogDescription>
            {event.type} on {event.collectionId}
          </DialogDescription>
        </DialogHeader>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Event ID</dt>
          <dd className="font-mono text-xs break-all">{event.eventId}</dd>
          <dt className="text-muted-foreground">Key</dt>
          <dd className="font-mono text-xs break-all">{event.key}</dd>
          <dt className="text-muted-foreground">Global seq</dt>
          <dd>{event.globalSeq ?? "—"}</dd>
          <dt className="text-muted-foreground">Status</dt>
          <dd>
            <SyncStatusBadge event={event} syncedLabel={syncedLabel} pendingLabel={pendingLabel} />
          </dd>
          <dt className="text-muted-foreground">Time</dt>
          <dd>{formatEventDate(event.timestamp)}</dd>
          {event.lastError ? (
            <>
              <dt className="text-muted-foreground">Last error</dt>
              <dd className="text-error break-words" data-test="event-last-error">
                {event.lastError}
              </dd>
            </>
          ) : null}
        </dl>

        <pre className="bg-muted max-h-[45vh] overflow-auto rounded-md p-4 text-xs">
          {JSON.stringify(event.payload, null, 2)}
        </pre>

        {onDelete ? (
          <DialogFooter>
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={() => void handleDelete(onDelete)}
              data-test="event-payload-delete-btn"
            >
              {pending ? <Spinner /> : <Trash2 />}
              Delete event
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
