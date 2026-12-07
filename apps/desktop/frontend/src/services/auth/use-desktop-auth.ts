import { useSyncExternalStore } from "react";
import { desktopAuth } from "./desktop-auth";

export function useDesktopAuth() {
  return useSyncExternalStore(
    (onStoreChange) => desktopAuth.observe({ onChange: onStoreChange }),
    desktopAuth.getSnapshot,
    desktopAuth.getSnapshot,
  );
}
