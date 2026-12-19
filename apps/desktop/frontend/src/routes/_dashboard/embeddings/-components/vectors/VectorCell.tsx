/* One row's vector: a short preview that expands to every value, with a
   button to copy them as JSON. */
import { Button } from "@/components/ui/button";
import { Copy } from "lucide-react";
import { useState } from "react";

export function VectorCell({ vector }: { vector: number[] | null | undefined }) {
  const [copied, setCopied] = useState(false);
  if (!vector || vector.length === 0) {
    return <span className="text-muted-foreground">–</span>;
  }
  const json = JSON.stringify(vector);
  const preview = vector
    .slice(0, 4)
    .map((value) => value.toFixed(3))
    .join(", ");

  async function copy() {
    await navigator.clipboard.writeText(json);
    setCopied(true);
  }

  return (
    <details className="max-w-md">
      <summary className="cursor-pointer font-mono text-xs text-muted-foreground">
        [{preview}…] ({vector.length}d)
      </summary>
      <div className="mt-1 flex flex-col items-start gap-1">
        <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
          <Copy className="size-3.5" aria-hidden />
          {copied ? "Copied" : "Copy JSON"}
        </Button>
        <pre className="max-h-40 w-full overflow-auto rounded bg-base-content/5 p-2 font-mono text-[10px] break-all whitespace-pre-wrap text-muted-foreground">
          {json}
        </pre>
      </div>
    </details>
  );
}
