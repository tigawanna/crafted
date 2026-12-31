import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Wrench } from "lucide-react";
import { AdminActionCard } from "../../-components/AdminActionCard";
import { SquashEventLogForm } from "../../-components/SquashEventLogForm";

export function DataActionsSheet() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <button className="btn btn-primary btn-sm" data-test="admin-data-actions-open">
          <Wrench className="size-4" />
          Actions
        </button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg" data-test="admin-data-actions">
        <SheetHeader>
          <SheetTitle>Data actions</SheetTitle>
          <SheetDescription>Maintenance for the server event log.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 px-4 pb-6">
          <AdminActionCard
            title="Squash the event log"
            description="Keeps a replay-safe snapshot or tombstone for each row and drops older events after the retention window. Cloud Run executes the scheduled weekly pass."
            data-test="admin-squash-action"
          >
            <SquashEventLogForm />
          </AdminActionCard>
        </div>
      </SheetContent>
    </Sheet>
  );
}
