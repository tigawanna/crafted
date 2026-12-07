/* Display toggles for the JSON editor: sidebar plus the settings dialog switches. */
import { useState } from "react";
import type { JsonEditorDisplay } from "./JsonEditorBody";

export function useJsonEditorDisplay() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [treeShowValues, setTreeShowValues] = useState(false);
  const [treeShowCounts, setTreeShowCounts] = useState(false);
  const [editorShowDescriptions, setEditorShowDescriptions] = useState(false);
  const [editorShowCounts, setEditorShowCounts] = useState(false);

  const display: JsonEditorDisplay = {
    sidebarOpen,
    treeShowValues,
    treeShowCounts,
    editorShowDescriptions,
    editorShowCounts,
  };

  return {
    display,
    setSidebarOpen,
    /** Spread onto `SettingsDialog`. */
    settings: {
      treeShowValues,
      setTreeShowValues,
      treeShowCounts,
      setTreeShowCounts,
      editorShowDescriptions,
      setEditorShowDescriptions,
      editorShowCounts,
      setEditorShowCounts,
    },
  };
}
