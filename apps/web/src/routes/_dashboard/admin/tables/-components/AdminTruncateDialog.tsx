/* Empties a table, or deletes its rows older than a date. The server recounts and rechecks everything. */
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { truncateAdminTable } from "@/data-access-layer/admin/admin-mutations";
import { adminTruncatePreviewQueryOptions } from "@/data-access-layer/admin/admin-query-options";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Eraser } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { TruncatePreview } from "./TruncatePreview";
import { TruncateScopeFields, type TruncateScope } from "./TruncateScopeFields";

export function AdminTruncateDialog({ table }: { table: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="btn btn-error btn-outline btn-sm h-9"
          data-test="admin-table-truncate"
        >
          <Eraser className="size-4" /> Truncate
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg" data-test="admin-truncate-dialog">
        {open ? <TruncateBody table={table} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function TruncateBody({ table, onDone }: { table: string; onDone: () => void }) {
  const [scope, setScope] = useState<TruncateScope>("all");
  const [column, setColumn] = useState<string | null>(null);
  const [before, setBefore] = useState("");
  const [confirm, setConfirm] = useState("");

  const whole = useQuery(adminTruncatePreviewQueryOptions({ table }));
  const columns = whole.data?.cutoffColumns ?? [];
  const activeColumn =
    column ?? (columns.includes("created_at") ? "created_at" : (columns[0] ?? null));
  const beforeMs = before ? new Date(before).getTime() : Number.NaN;
  const cutoff =
    scope === "older" && activeColumn && Number.isFinite(beforeMs)
      ? { column: activeColumn, before: beforeMs }
      : undefined;
  // No placeholder data: an old count must not stand next to a new date.
  const older = useQuery({
    ...adminTruncatePreviewQueryOptions({ table, cutoff }),
    enabled: Boolean(cutoff),
  });
  const waitingForDate = scope === "older" && !cutoff;
  const shown = scope === "all" ? whole : older;
  const preview = waitingForDate ? undefined : shown.data;

  const mutation = useMutation({
    mutationFn: () => truncateAdminTable({ table, confirm, cutoff }),
    onSuccess(result) {
      toast.success(`Deleted ${result.deleted.toLocaleString()} rows from ${table}`);
      onDone();
    },
    onError(err: unknown) {
      toast.error("Truncate failed", { description: unwrapUnknownError(err).message });
    },
    meta: { invalidates: [["admin"]] },
  });

  const canSubmit =
    preview?.mode === "direct" &&
    preview.rows > 0 &&
    preview.blockedBy.length === 0 &&
    confirm === table &&
    !mutation.isPending;

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          Truncate <span className="font-mono">{table}</span>
        </DialogTitle>
        <DialogDescription>
          Deletes rows and keeps the table and its columns. This cannot be undone.
        </DialogDescription>
      </DialogHeader>

      {whole.data?.mode === "readonly" ? (
        <p className="text-sm text-error" data-test="admin-truncate-readonly">
          Sync depends on this table, so it is read-only.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <TruncateScopeFields
            scope={scope}
            onScopeChange={setScope}
            columns={columns}
            loaded={Boolean(whole.data)}
            column={activeColumn}
            onColumnChange={setColumn}
            before={before}
            onBeforeChange={setBefore}
          />
          <TruncatePreview
            preview={preview}
            error={waitingForDate ? null : shown.error}
            waitingForDate={waitingForDate}
          />
          <div className="flex flex-col gap-1">
            <Label className="text-xs" htmlFor="admin-truncate-confirm">
              Type <span className="font-mono">{table}</span> to confirm
            </Label>
            <Input
              id="admin-truncate-confirm"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              autoComplete="off"
              data-test="admin-truncate-confirm-input"
            />
          </div>
        </div>
      )}

      <DialogFooter>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDone}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-error btn-sm"
          disabled={!canSubmit}
          onClick={() => mutation.mutate()}
          data-test="admin-truncate-submit"
        >
          {mutation.isPending ? "Deleting…" : "Delete rows"}
        </button>
      </DialogFooter>
    </>
  );
}
