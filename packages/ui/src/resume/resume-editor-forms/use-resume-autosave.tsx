import { unwrapUnknownError } from "@repo/utils/errors";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useIncomingEdits } from "./synced-draft/use-synced-draft";

const SAVE_DELAY_MS = 2000;

export type ResumeAutosaveStatus = "saved" | "pending" | "saving" | "error";
/**
 * Saves a section shortly after its snapshot changes.
 * `save` is read from a ref so a new function each render does not retrigger the timer.
 */
export function useResumeAutosave({
  fingerprint,
  savedFingerprint,
  canSave,
  save,
}: {
  fingerprint: string;
  savedFingerprint: string;
  canSave: boolean;
  save: () => Promise<unknown>;
}): ResumeAutosaveStatus {
  const dirty = fingerprint !== savedFingerprint;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const saveRef = useRef(save);
  saveRef.current = save;
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!dirty || !canSave) return;
    const timer = window.setTimeout(() => {
      setSaving(true);
      setError(false);
      void saveRef
        .current()
        .then(() => {
          if (mountedRef.current) setError(false);
        })
        .catch((err: unknown) => {
          if (!mountedRef.current) return;
          setError(true);
          toast.error("Failed to save", { description: unwrapUnknownError(err).message });
        })
        .finally(() => {
          if (mountedRef.current) setSaving(false);
        });
    }, SAVE_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [canSave, dirty, fingerprint]);

  if (error) return "error";
  if (saving) return "saving";
  if (dirty) return "pending";
  return "saved";
}

/**
 * Watches a draft object and autosaves it when it differs from the last saved
 * copy. Edits that land on the saved row meanwhile are merged into the draft
 * through `apply`, so autosave never writes an old copy back over them.
 */
export function DraftAutosave<T extends object>({
  value,
  saved,
  canSave,
  blocked,
  save,
  apply,
}: {
  value: T;
  saved: T;
  canSave: boolean;
  blocked?: string;
  save: (value: T) => Promise<unknown>;
  /** Puts merged values into the form. */
  apply: (next: T) => void;
}) {
  const { markSaving } = useIncomingEdits({ saved, draft: value, apply });
  const status = useResumeAutosave({
    fingerprint: JSON.stringify(value),
    savedFingerprint: JSON.stringify(saved),
    canSave,
    save: () => {
      markSaving(value);
      return save(value);
    },
  });
  return <AutosaveStatus status={status} blocked={canSave ? undefined : blocked} />;
}

export function AutosaveStatus({
  status,
  blocked,
}: {
  status: ResumeAutosaveStatus;
  /** Shown instead of "Unsaved" when the draft cannot be saved yet. */
  blocked?: string;
}) {
  let text = "Saved";
  if (status === "saving") text = "Saving…";
  else if (status === "error") text = "Could not save";
  else if (status === "pending") text = blocked ?? "Unsaved";

  return (
    <p className="text-muted-foreground text-xs" data-test="autosave-status">
      {text}
    </p>
  );
}
