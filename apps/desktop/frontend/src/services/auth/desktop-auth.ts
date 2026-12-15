/* Desktop auth: a thin store over the Go auth service. Tokens stay in Go. */
import { Events } from "@wailsio/runtime";
import { AuthChanged } from "../../../bindings/events";
import {
  type SessionInfo,
  Status,
} from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/auth/models";
import * as AuthService from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/auth/service";

export type { SessionInfo };
export { Status };

const loading: SessionInfo = {
  status: Status.StatusLoading,
  user: null,
  persistent: true,
  pending: false,
  deepLinks: false,
  error: "",
};

/** Browser preview (`pnpm desktop:ui`) has no Go host; report it instead of hanging. */
const noRuntime: SessionInfo = {
  ...loading,
  status: Status.StatusUnauthenticated,
  error: "Sign-in needs the desktop app (Go runtime not running).",
};

function createDesktopAuth() {
  let snapshot = loading;
  const listeners = new Set<() => void>();
  let started = false;

  const set = ({ next }: { next: SessionInfo }) => {
    snapshot = next;
    for (const listener of listeners) listener();
  };

  const start = () => {
    if (started) return;
    started = true;
    try {
      Events.On(AuthChanged, (event: { data: SessionInfo }) => set({ next: event.data }));
    } catch {
      set({ next: noRuntime });
      return;
    }
    AuthService.Session()
      .then((next) => set({ next }))
      .catch(() => set({ next: noRuntime }));
  };

  return {
    getSnapshot: () => snapshot,
    observe({ onChange }: { onChange: () => void }) {
      start();
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    /** Opens the system browser. `useLoopback` uses the 127.0.0.1 callback instead of the deep link. */
    startSignIn: ({ useLoopback }: { useLoopback: boolean }) =>
      AuthService.StartSignIn(useLoopback),
    cancelSignIn: () => AuthService.CancelSignIn(),
    signOut: () => AuthService.SignOut(),
    /** Bearer for Nest (Gateway or direct); `null` when signed out. */
    async getIdToken({ forceRefresh = false }: { forceRefresh?: boolean } = {}) {
      const token = await AuthService.GetIdToken(forceRefresh);
      return token === "" ? null : token;
    },
  };
}

export const desktopAuth = createDesktopAuth();
