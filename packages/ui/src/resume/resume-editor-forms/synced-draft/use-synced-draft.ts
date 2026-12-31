/* Keeps an open form in step with the saved row while someone else (an agent, another device) edits it. */
import { useEffect, useRef, useState } from "react";
import { mergeDraft, sameContent, sameValue } from "./merge-draft";

/** A failed write puts the old row back within this time; a later change is a real edit. */
const ROLLBACK_MS = 5000;

/**
 * Merges changes to `saved` into the form's `draft` as they arrive. Without
 * this an open form keeps its old copy, sees that it differs from the saved
 * row, and autosaves the old copy over the new edit.
 *
 * Call `markSaving` with the value being saved, so the form knows it is no
 * longer an unsaved edit. `apply` is called only with a draft that changed.
 */
export function useIncomingEdits<T extends object>({
  saved,
  draft,
  apply,
}: {
  saved: T;
  draft: T;
  apply: (next: T) => void;
}) {
  // What the draft last agreed with, and the saved value last merged. Refs
  // survive a hidden tab: its effects stop, and the next run catches up.
  const baseRef = useRef(saved);
  const seenRef = useRef(saved);
  const savingRef = useRef<{ before: T; at: number } | null>(null);
  const [conflicts, setConflicts] = useState<(keyof T & string)[]>([]);
  const savedKey = JSON.stringify(saved);

  useEffect(() => {
    if (sameValue(saved, seenRef.current)) return;
    seenRef.current = saved;
    const saving = savingRef.current;
    if (
      saving &&
      Date.now() - saving.at < ROLLBACK_MS &&
      sameContent(saved, saving.before) &&
      !sameContent(draft, saving.before)
    ) {
      // Our own write failed and was rolled back: the user's text is unsaved again.
      savingRef.current = null;
      baseRef.current = saved;
      return;
    }
    const merged = mergeDraft({ base: baseRef.current, saved, draft });
    baseRef.current = saved;
    setConflicts((previous) => {
      const still = previous.filter((key) => !sameContent(merged.draft[key], saved[key]));
      return [...new Set([...still, ...merged.conflicts])];
    });
    if (!sameValue(merged.draft, draft)) apply(merged.draft);
    // Runs when the saved row changes; draft and apply are read as they are then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey]);

  return {
    conflicts,
    clearConflicts: () => setConflicts([]),
    markSaving: (value: T) => {
      savingRef.current = { before: seenRef.current, at: Date.now() };
      baseRef.current = value;
      setConflicts([]);
    },
  };
}

/** `useState` for a form over a saved row, with incoming edits merged in. */
export function useSyncedDraft<T extends object>({ saved }: { saved: T }) {
  const [draft, setDraft] = useState(saved);
  const { conflicts, clearConflicts, markSaving } = useIncomingEdits({
    saved,
    draft,
    apply: setDraft,
  });

  return {
    draft,
    setDraft,
    /** Fields changed elsewhere while the user was changing them too. */
    conflicts,
    markSaving,
    patch: (changes: Partial<T>) => setDraft((previous) => ({ ...previous, ...changes })),
    /** Drops the user's changes for the saved version. */
    reset: () => {
      setDraft(saved);
      clearConflicts();
    },
  };
}
