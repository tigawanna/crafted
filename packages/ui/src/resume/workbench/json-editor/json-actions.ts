/* Clipboard and download actions for the résumé JSON editor. */
import { buildSchemaPrompt } from "@repo/isomorphic/resume/prompt";
import type { JsonValue } from "@visual-json/core";
import { toast } from "sonner";

export function downloadJson({ value, name }: { value: JsonValue; name: string }) {
  const text = JSON.stringify(value, null, 2);
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(name || "resume").replace(/\s+/g, "_").toLowerCase()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function copyJson({ value }: { value: JsonValue }) {
  try {
    await navigator.clipboard.writeText(JSON.stringify(value, null, 2));
    toast.success("Copied to clipboard");
  } catch {
    toast.error("Failed to copy JSON to clipboard");
  }
}

export async function copySchemaPrompt() {
  try {
    await navigator.clipboard.writeText(buildSchemaPrompt());
    toast.success("Schema copied to clipboard");
  } catch {
    toast.error("Failed to copy schema to clipboard");
  }
}
