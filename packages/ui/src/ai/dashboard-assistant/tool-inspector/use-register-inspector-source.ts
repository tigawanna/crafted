import {
  notifyInspectorSource,
  registerInspectorSource,
  type InspectorSource,
} from "@repo/ai-chat/tools/inspector/source-store";
import { useEffect, useRef } from "react";

/**
 * Lets the dev tool inspector look at this chat while it is mounted (and
 * `enabled`). `get` is read lazily, so it always sees the chat's latest
 * context; change `revision` when the tools it returns change (a new page).
 * Does nothing in production builds.
 */
export function useRegisterInspectorSource({
  id,
  enabled,
  revision,
  get,
}: {
  id: string;
  enabled: boolean;
  revision: string;
  get: () => InspectorSource;
}) {
  const getRef = useRef(get);
  getRef.current = get;
  const active = import.meta.env.DEV && enabled;

  useEffect(() => {
    if (!active) return;
    return registerInspectorSource({ id, get: () => getRef.current() });
  }, [active, id]);

  useEffect(() => {
    if (active) notifyInspectorSource();
  }, [active, revision]);
}
