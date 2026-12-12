/* Download the local library as JSON, restore rows from a backup file, or reset to empty. */
import {
  backupDownloadFilename,
  buildLocalBackup,
  parseLocalBackupJson,
  restoreLocalBackup,
} from "@repo/app-db/backup/local-backup";
import { useAppDb } from "@repo/app-db/react";
import { unwrapUnknownError } from "@repo/utils/errors";
import { Download, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { BackupActionRow } from "./BackupActionRow";
import { ResetLocalDataDialog } from "./ResetLocalDataDialog";

function downloadJson(filename: string, text: string) {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Export, restore and reset rows over the host AppDb. */
export function LocalBackupControls({ scope = "this device" }: { scope?: string }) {
  const db = useAppDb();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);

  async function handleExport() {
    setExporting(true);
    try {
      const backup = buildLocalBackup(db);
      downloadJson(backupDownloadFilename(backup.exportedAt), JSON.stringify(backup, null, 2));
      const rowCount = Object.values(backup.collections).reduce(
        (sum, rows) => sum + rows.length,
        0,
      );
      toast.success("Local dataset exported", {
        description: `${rowCount} rows across ${Object.keys(backup.collections).length} collections`,
      });
    } catch (err: unknown) {
      toast.error("Export failed", {
        description: unwrapUnknownError(err).message,
      });
    } finally {
      setExporting(false);
    }
  }

  async function handleImportFile(file: File) {
    setImporting(true);
    try {
      const text = await file.text();
      const backup = parseLocalBackupJson(text);
      const stats = restoreLocalBackup(db, backup);
      if (stats.failed > 0) {
        toast.error("Import finished with errors", {
          description: `Applied ${stats.applied}, skipped ${stats.skipped}, failed ${stats.failed}. Check the console.`,
        });
        return;
      }
      toast.success("Backup restored", {
        description: `Applied ${stats.applied} changes, skipped ${stats.skipped} existing rows`,
      });
    } catch (err: unknown) {
      toast.error("Import failed", {
        description: unwrapUnknownError(err).message,
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const busy = exporting || importing;

  return (
    <div
      className="divide-border/60 bg-background/40 flex flex-col divide-y overflow-hidden rounded-xl border border-border/60"
      data-test="local-backup-section"
    >
      <BackupActionRow
        icon={Download}
        title="Download backup"
        description={`Save everything on ${scope} as a JSON file.`}
        action={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void handleExport()}
            disabled={busy}
            data-test="local-backup-export-btn"
          >
            {exporting ? "Exporting…" : "Download"}
          </Button>
        }
      />
      <BackupActionRow
        icon={Upload}
        title="Restore from file"
        description={`Adds rows missing from ${scope}. Rows with matching ids stay as they are.`}
        action={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
            data-test="local-backup-import-btn"
          >
            {importing ? "Restoring…" : "Choose file"}
          </Button>
        }
      />
      <BackupActionRow
        icon={Trash2}
        tone="danger"
        title="Reset local data"
        description={`Delete every résumé, job and document on ${scope} and start from zero.`}
        action={<ResetLocalDataDialog scope={scope} disabled={busy} />}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        data-test="local-backup-file-input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleImportFile(file);
        }}
      />
    </div>
  );
}
