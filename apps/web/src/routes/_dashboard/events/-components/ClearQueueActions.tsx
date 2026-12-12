/* Clear outbox / inbox on web. Both queues are event-sourced meta collections:
   deleting from them drops the events without authoring new ones. */
import { ClearQueueButton } from "@/components/sync-events/ClearQueueButton";
import { useEventSourcedDb } from "@/data-access-layer/event-sourced/provider";

export function ClearOutboxButton() {
  const db = useEventSourcedDb();
  async function clear() {
    // Only events not yet pushed; pushed ones are history the server already has.
    const pending = db.collections.outbox.toArray
      .filter((event) => !event.sync)
      .map((event) => event.eventId);
    if (pending.length === 0) return 0;
    await db.collections.outbox.delete(pending).isPersisted.promise;
    return pending.length;
  }
  return (
    <ClearQueueButton
      queue="outbox"
      description="Every change waiting to be pushed is dropped and never reaches your account. Rows in this browser keep those changes, so it and your account stay different until you reset local data in Settings."
      onClear={clear}
    />
  );
}

export function ClearInboxButton() {
  const db = useEventSourcedDb();
  async function clear() {
    const keys = [...db.collections.inbox.keys()];
    if (keys.length === 0) return 0;
    await db.collections.inbox.delete(keys).isPersisted.promise;
    return keys.length;
  }
  return (
    <ClearQueueButton
      queue="inbox"
      description="Events received from your account are removed from this browser's history. Rows are not changed."
      onClear={clear}
    />
  );
}
