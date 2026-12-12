/* Outbox / Inbox / Dead letter switcher for the events pages (web and desktop).
   The stock shadcn active state (bg-input/30 in dark mode) all but disappears in
   the DaisyUI themes, so the selected queue gets the primary fill here. */
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { eventQueueTabSchema, type EventQueueTab } from "@repo/app-db/query/list-search";

const activeClass =
  "data-[state=active]:bg-primary data-[state=active]:text-primary-content data-[state=active]:shadow-sm dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-content dark:data-[state=active]:border-transparent";

const QUEUES: Array<{ value: EventQueueTab; label: string }> = [
  { value: "outbox", label: "Outbox" },
  { value: "inbox", label: "Inbox" },
  { value: "deadletter", label: "Dead letter" },
];

export function EventQueueTabs({
  value,
  onValueChange,
}: {
  value: EventQueueTab;
  onValueChange: (tab: EventQueueTab) => void;
}) {
  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        const parsed = eventQueueTabSchema.safeParse(next);
        if (parsed.success) onValueChange(parsed.data);
      }}
    >
      <TabsList className="bg-base-200 h-9" data-test="events-tabs">
        {QUEUES.map((queue) => (
          <TabsTrigger key={queue.value} value={queue.value} className={`px-3 ${activeClass}`}>
            {queue.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
