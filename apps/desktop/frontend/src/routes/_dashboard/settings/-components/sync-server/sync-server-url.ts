/* Client-side check of a custom sync URL, matching Go's validateTargetURL:
   https anywhere, plain http only for this machine (the token would otherwise
   cross the network in the clear). Go validates again; this is for the form. */
import { z } from "zod";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export const syncServerUrlSchema = z.url().refine(
  (value) => {
    // Zod runs refine even after z.url() failed, so guard the parse.
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return url.protocol === "https:" || (url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname));
  },
  { message: "Use https (http only for localhost)" },
);

/** Error text for the URL field, or undefined when it is usable. */
export function syncServerUrlError({ value }: { value: string }): string | undefined {
  const result = syncServerUrlSchema.safeParse(value.trim());
  return result.success ? undefined : (result.error.issues[0]?.message ?? "Enter a valid URL");
}
