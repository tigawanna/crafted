import { useEffect, useRef, useState } from "react";

interface UseDebouncedAutosaveOptions {
  /** Serialized draft. A save runs only when it differs from the last saved one. */
  signature: string;
  /** Persists the current draft. Called at most once per distinct signature. */
  save: () => void;
  /** Hold the debounced save while inputs it depends on are still loading. */
  ready?: boolean;
  delayMs?: number;
}

/**
 * Saves a draft a short while after the last change, and once more on unmount so
 * closing the surface never drops edits. The first signature counts as saved, so
 * mounting writes nothing.
 */
export function useDebouncedAutosave({
  signature,
  save,
  ready = true,
  delayMs = 600,
}: UseDebouncedAutosaveOptions) {
  const [savedSignature, setSavedSignature] = useState(signature);
  const latestRef = useRef({ signature, save, savedSignature });

  useEffect(() => {
    latestRef.current = { signature, save, savedSignature: latestRef.current.savedSignature };
  });

  function flush() {
    const latest = latestRef.current;
    if (latest.signature === latest.savedSignature) return;
    latest.savedSignature = latest.signature;
    latest.save();
    setSavedSignature(latest.signature);
  }

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(flush, delayMs);
    return () => clearTimeout(timer);
    // flush reads the latest draft through latestRef, so only these inputs restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, ready, delayMs]);

  useEffect(() => {
    return () => flush();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { pending: signature !== savedSignature };
}
