/* Résumé JSON tab: tree/raw/diff editing, paste or drop a file, save through the import review. */
import { useResumeWorkspace } from "../../resume-workspace/ResumeWorkspaceContext";
import {
  resumeDocumentV1Schema,
  safeParseResumeJson,
  type ResumeDocumentV1,
} from "@repo/isomorphic/resume/schema";
import { useDebouncedValue } from "../../../hooks/common/use-debounced-value";
import type { JsonValue } from "@visual-json/core";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  useResumeImportPending,
  useResumeWorkbench,
  useResumeWorkbenchActions,
  useWorkbenchDocument,
} from "../workbench-context";
import { PasteDialog, SettingsDialog } from "./dialogs";
import { JsonToolbar } from "./json-toolbar";
import { copyJson, copySchemaPrompt, downloadJson } from "./json-actions";
import { JsonEditorBody } from "./JsonEditorBody";
import { useJsonEditorDisplay } from "./use-json-editor-display";
import { useJsonFileDrop } from "./use-json-file-drop";
import type { ViewMode } from "./types";

function asJsonValue(doc: ResumeDocumentV1) {
  return doc as unknown as JsonValue;
}

export function ResumeJsonTab() {
  const { resume } = useResumeWorkspace();
  const doc = useWorkbenchDocument();
  const openedJson = asJsonValue(useResumeWorkbench((state) => state.openedDocument));
  const { importDocument } = useResumeWorkbenchActions();
  const isImporting = useResumeImportPending();

  const [jsonValue, setJsonValue] = useState<JsonValue>(() => asJsonValue(doc));
  const [viewMode, setViewMode] = useState<ViewMode>("tree");
  const [rawText, setRawText] = useState("");
  const [rawError, setRawError] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  // Tracks the validated pending doc ready for save
  const [pendingDoc, setPendingDoc] = useState<ResumeDocumentV1 | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const { display, setSidebarOpen, settings } = useJsonEditorDisplay();

  // Paste dialog
  const [pasteDialogOpen, setPasteDialogOpen] = useState(false);

  const dropRef = useRef<HTMLDivElement>(null);
  const isDragOver = useJsonFileDrop({ ref: dropRef, onText: loadAndValidateJson });

  // Debounce jsonValue changes so we don't validate on every keystroke
  const { debouncedValue: debouncedJson } = useDebouncedValue(jsonValue, 500);
  const lastPropagatedRef = useRef<JsonValue>(jsonValue);

  // Sync editor state when the collection loads (on-demand) or updates externally
  const lastSyncedDocRef = useRef<string | null>(null);
  useEffect(() => {
    const docStr = JSON.stringify(doc);
    if (lastSyncedDocRef.current === docStr) return;
    lastSyncedDocRef.current = docStr;

    const asJson = asJsonValue(doc);
    setJsonValue(asJson);
    setRawText(JSON.stringify(doc, null, 2));
    lastPropagatedRef.current = asJson;
    setPendingDoc(null);
  }, [doc]);

  // Validate debounced edits and mark as pending
  useEffect(() => {
    if (debouncedJson === lastPropagatedRef.current) return;
    const result = resumeDocumentV1Schema.safeParse(debouncedJson);
    if (result.success) {
      lastPropagatedRef.current = debouncedJson;
      setPendingDoc(result.data);
    }
  }, [debouncedJson]);

  // ─── Save (matched against the library, reviewed when ambiguous) ──

  function handleSave() {
    if (!pendingDoc) return;
    importDocument(pendingDoc, { onApplied: () => setPendingDoc(null) });
  }

  /* ---- helpers ---- */

  function loadAndValidateJson(text: string) {
    const result = safeParseResumeJson(text);
    if (result.ok) {
      setJsonValue(asJsonValue(result.data));
      setRawText(JSON.stringify(result.data, null, 2));
      setRawError(null);
      setParseError(null);
      setPendingDoc(result.data);
      toast.success("Resume JSON imported");
    } else {
      setParseError(result.error);
    }
  }

  async function handlePaste() {
    try {
      const text = await navigator.clipboard.readText();
      loadAndValidateJson(text);
    } catch {
      setPasteDialogOpen(true);
    }
  }

  function handleRawChange(newText: string) {
    setRawText(newText);
    try {
      const parsed = JSON.parse(newText);
      setRawError(null);
      setJsonValue(parsed);
    } catch (e: unknown) {
      setRawError(e instanceof Error ? e.message : "Invalid JSON");
    }
  }

  return (
    <div
      ref={dropRef}
      className="relative flex min-w-0 flex-col overflow-hidden px-4"
      data-test="resume-json-tab"
    >
      {/* Drag overlay */}
      {isDragOver && (
        <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="border-primary rounded-lg border-2 border-dashed p-8">
            <span className="text-foreground font-mono text-lg">Drop resume JSON file here</span>
          </div>
        </div>
      )}

      {/* Parse error banner */}
      {parseError && (
        <div className="border-border flex shrink-0 items-center justify-between border-b bg-red-100 px-3 py-1.5 text-xs text-red-700 dark:bg-red-950 dark:text-red-400">
          <span>{parseError}</span>
          <button type="button" onClick={() => setParseError(null)}>
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Toolbar */}
      <JsonToolbar
        viewMode={viewMode}
        setViewMode={setViewMode}
        sidebarOpen={display.sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        onPaste={handlePaste}
        onDownload={() => downloadJson({ value: jsonValue, name: resume.name })}
        onCopy={() => copyJson({ value: jsonValue })}
        onCopySchema={copySchemaPrompt}
        onOpenSettings={() => setSettingsOpen(true)}
        onSave={handleSave}
        isSaving={isImporting}
        hasChanges={pendingDoc !== null}
      />

      {/* Editor area */}
      <div className="min-h-140 flex-1 overflow-hidden rounded-lg border">
        <JsonEditorBody
          viewMode={viewMode}
          jsonValue={jsonValue}
          openedJson={openedJson}
          rawText={rawText}
          rawError={rawError}
          display={display}
          onRawChange={handleRawChange}
          onTreeChange={(value) => {
            setJsonValue(value);
            setRawText(JSON.stringify(value, null, 2));
          }}
        />
      </div>

      {/* Dialogs */}
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} {...settings} />
      <PasteDialog
        open={pasteDialogOpen}
        onOpenChange={setPasteDialogOpen}
        onSubmit={loadAndValidateJson}
      />
    </div>
  );
}
