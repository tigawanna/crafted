/* "Copy install script": copies the install command for the visitor's OS.
   The page is prerendered, so the OS is checked on click, not at render. */
import { unwrapUnknownError } from "@repo/utils/errors";
import { Check, Terminal } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { installCommandForThisDevice } from "./commands";

export function CopyInstallButton({ dataTest }: { dataTest?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const { platform, command } = installCommandForThisDevice();
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      toast.success("Install script copied", {
        description: `Paste it into a terminal (${platform}).`,
      });
    } catch (err: unknown) {
      toast.error("Could not copy", { description: unwrapUnknownError(err).message });
    }
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      data-test={dataTest}
      className="flex items-center gap-2 border border-border/60 px-6 py-3 font-mono text-sm text-base-content transition-colors hover:border-primary/40 hover:text-primary"
    >
      {copied ? <Check className="size-4 text-primary" /> : <Terminal className="size-4" />}
      {copied ? "Copied" : "Copy install script"}
    </button>
  );
}
