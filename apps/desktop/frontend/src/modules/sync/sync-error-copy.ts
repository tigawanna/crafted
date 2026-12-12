/* Turns the Go store's raw sync error (an HTTP client message) into a short
   title and hint people can act on. The raw text stays available as details. */

export type SyncErrorCopy = { title: string; hint: string };

const UNREACHABLE =
  /connection refused|dial tcp|no such host|network is unreachable|i\/o timeout|deadline exceeded|connection reset/i;
const SIGNED_OUT = /\b401\b|\b403\b|unauthori[sz]ed|forbidden|id token|not signed in/i;

export function describeSyncError({ message }: { message: string }): SyncErrorCopy {
  if (UNREACHABLE.test(message)) {
    return {
      title: "Can't reach the sync server",
      hint: "Changes stay on this device and sync once it's back.",
    };
  }
  if (SIGNED_OUT.test(message)) {
    return { title: "Sign in again to sync", hint: "Your changes are safe on this device." };
  }
  return { title: "Sync failed", hint: "Changes stay on this device and retry automatically." };
}
