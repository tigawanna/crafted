import { Button } from "../../../ui/button";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

/** Copies `text`; shows a tick for a moment. With `label`, a small text button; without, an icon. */
export function CopyButton({
  text,
  label,
  title,
}: {
  text: string;
  label?: string;
  title: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch (error: unknown) {
      toast.error("Could not copy", {
        description: error instanceof Error ? error.message : "Clipboard is unavailable",
      });
    }
  }

  const Icon = copied ? Check : Copy;
  return (
    <Button
      type="button"
      variant="ghost"
      size={label ? "xs" : "icon-xs"}
      className="shrink-0 text-muted-foreground hover:text-primary"
      onClick={() => void copy()}
      aria-label={title}
      title={title}
      data-test="tool-inspector-copy"
    >
      <Icon />
      {label}
    </Button>
  );
}
