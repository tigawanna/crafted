/* The editor area for the current view mode: raw text, diff against the opened copy, or tree. */
import type { JsonValue } from "@visual-json/core";
import { DiffView, JsonEditor } from "@visual-json/react";
import { VJ_THEME_VARS } from "./theme-vars";
import type { ViewMode } from "./types";

export type JsonEditorDisplay = {
  sidebarOpen: boolean;
  treeShowValues: boolean;
  treeShowCounts: boolean;
  editorShowDescriptions: boolean;
  editorShowCounts: boolean;
};

type JsonEditorBodyProps = {
  viewMode: ViewMode;
  jsonValue: JsonValue;
  openedJson: JsonValue;
  rawText: string;
  rawError: string | null;
  display: JsonEditorDisplay;
  onRawChange: (text: string) => void;
  onTreeChange: (value: JsonValue) => void;
};

export function JsonEditorBody({
  viewMode,
  jsonValue,
  openedJson,
  rawText,
  rawError,
  display,
  onRawChange,
  onTreeChange,
}: JsonEditorBodyProps) {
  if (viewMode === "raw") {
    return (
      <div className="bg-base-300 flex h-full min-h-[50vh] flex-col">
        {rawError ? (
          <div className="border-border shrink-0 border-b bg-red-100 px-3 py-1.5 text-xs text-red-700 dark:bg-red-950 dark:text-red-400">
            {rawError}
          </div>
        ) : null}
        <textarea
          value={rawText}
          onChange={(event) => onRawChange(event.target.value)}
          spellCheck={false}
          className="text-foreground w-full flex-1 resize-none border-none bg-transparent p-4 font-mono text-sm leading-relaxed outline-none"
        />
      </div>
    );
  }
  if (viewMode === "diff") {
    return <DiffView originalJson={openedJson} currentJson={jsonValue} />;
  }
  return (
    <div className="flex h-full p-5" style={VJ_THEME_VARS}>
      <JsonEditor
        value={jsonValue}
        onChange={onTreeChange}
        treeShowValues={display.treeShowValues}
        treeShowCounts={display.treeShowCounts}
        editorShowDescriptions={display.editorShowDescriptions}
        editorShowCounts={display.editorShowCounts}
        sidebarOpen={display.sidebarOpen}
        style={VJ_THEME_VARS}
      />
    </div>
  );
}
