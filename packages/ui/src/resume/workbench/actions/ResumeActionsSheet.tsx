/* Side sheet of résumé actions: files, history, delete. Hosts add their own buttons via slots. */
import { ClipboardCopy, FileDown, FileUp, GitFork, PanelRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../../../ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../../../ui/sheet";
import { ResumeHistory } from "../../history/ResumeHistory";
import { useResumeWorkbench, useResumeWorkbenchActions } from "../workbench-context";
import { DeleteResumeButton } from "./DeleteResumeButton";
import { useResumeActions } from "./use-resume-actions";

type ResumeActionsSheetProps = {
  /** Beside the title (web: sign-in link when signed out). */
  headerExtra?: ReactNode;
  /** After the file buttons, in the same two-column grid (web: Make public). */
  extraActions?: ReactNode;
};

const ACTION_CLASS = "h-9 justify-start gap-2 px-2.5";

export function ResumeActionsSheet({ headerExtra, extraActions }: ResumeActionsSheetProps) {
  const open = useResumeWorkbench((state) => state.dialog === "actions");
  const { openDialog, closeDialog, setDialogOpen } = useResumeWorkbenchActions();
  const { db, resumeId, title, savingPdf, cloneCurrent, copyJson, savePdf, deleteCurrent } =
    useResumeActions();

  return (
    <Sheet open={open} onOpenChange={(next) => setDialogOpen("actions", next)}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2" data-test="resume-actions-btn">
          <PanelRight className="size-4" />
          Actions
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className="w-full gap-0 p-0 sm:max-w-md"
        data-test="resume-actions-sheet"
      >
        <SheetHeader className="border-b pr-12">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <SheetTitle className="text-xs font-medium tracking-wide text-base-content/60 uppercase">
              Résumé actions
            </SheetTitle>
            {headerExtra}
          </div>
          <SheetDescription className="sr-only">
            Clone, import, export or delete “{title}”.
          </SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-4">
          <section className="flex flex-col gap-2">
            <h3 className="text-xs font-medium tracking-wide text-base-content/60 uppercase">
              Copy & files
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                size="sm"
                className={ACTION_CLASS}
                onClick={() => void cloneCurrent()}
                title="Clone keeps the same library entries"
                data-test="clone-resume-btn"
              >
                <GitFork className="text-base-content/70 size-4" />
                Clone
              </Button>
              <Button
                variant="outline"
                size="sm"
                className={ACTION_CLASS}
                onClick={() => openDialog("import-json")}
                title="Import replaces this résumé from JSON"
                data-test="import-resume-json-btn"
              >
                <FileUp className="text-base-content/70 size-4" />
                Import
              </Button>
              <Button
                variant="outline"
                size="sm"
                className={ACTION_CLASS}
                onClick={() => void copyJson()}
                title="Copy JSON puts the current document on the clipboard"
                data-test="export-resume-json-btn"
              >
                <ClipboardCopy className="text-base-content/70 size-4" />
                Copy JSON
              </Button>
              <Button
                variant="outline"
                size="sm"
                className={ACTION_CLASS}
                disabled={savingPdf}
                onClick={() => void savePdf()}
                data-test="save-resume-pdf-btn"
              >
                <FileDown className="text-base-content/70 size-4" />
                {savingPdf ? "Saving…" : "Save PDF"}
              </Button>
              {extraActions}
            </div>
          </section>

          <section className="mt-auto flex min-h-0 flex-col gap-2">
            <h3 className="text-xs font-medium tracking-wide text-base-content/60 uppercase">
              History
            </h3>
            <ResumeHistory db={db} resumeId={resumeId} onOpenFull={closeDialog} />
          </section>
        </div>

        <SheetFooter className="border-t px-4 py-3">
          <DeleteResumeButton title={title} onDelete={() => void deleteCurrent()} />
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
