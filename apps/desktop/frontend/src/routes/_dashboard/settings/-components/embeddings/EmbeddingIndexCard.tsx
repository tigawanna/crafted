/* Settings → Embeddings: what is indexed. Go re-embeds a row when it changes,
   re-indexes everything every 14 days, and on the button below. */
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { embeddingsClient } from "@/modules/embeddings/embeddings-client";
import {
  EMBEDDING_COUNTS_KEY,
  embeddingCountsQueryOptions,
  embeddingIndexQueryOptions,
} from "@/modules/embeddings/queries";
import { useIndexLive } from "@/modules/embeddings/use-index-live";
import { formatLocaleDateTime } from "@repo/utils/date-helpers";
import { useMutation, useQuery } from "@tanstack/react-query";
import { RefreshCw, Trash2 } from "lucide-react";
import { SettingsCard } from "../SettingsCard";

export function EmbeddingIndexCard() {
  useIndexLive();
  const { data: status } = useQuery(embeddingIndexQueryOptions);
  const { data: counts = [] } = useQuery(embeddingCountsQueryOptions);
  const reindex = useMutation({ mutationFn: () => embeddingsClient.reindex() });
  const forget = useMutation({
    mutationFn: () => embeddingsClient.deleteEmbeddings(),
    meta: { invalidates: [EMBEDDING_COUNTS_KEY] },
  });
  const running = status?.running === true;
  const lastRun = status?.lastFullRun ? formatLocaleDateTime(status.lastFullRun) : "never";

  return (
    <SettingsCard
      id="embedding-index"
      title="Index"
      description="Vectors are 256 numbers per row, kept on this device and never synced. Edits are indexed as you make them; everything is re-indexed every 14 days."
    >
      <IndexProgress running={running} done={status?.done ?? 0} total={status?.total ?? 0} />
      {status?.error ? <p className="text-sm text-error">{status.error}</p> : null}
      <table className="w-full text-sm" data-test="embedding-counts">
        <tbody>
          {counts.map((count) => (
            <tr key={count.collection} className="border-b border-base-content/5 last:border-b-0">
              <td className="py-1.5">{count.label}</td>
              <td className="py-1.5 text-right tabular-nums text-muted-foreground">
                {count.embedded} / {count.rows}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-muted-foreground">Last full re-index: {lastRun}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={() => reindex.mutate()}
          disabled={running}
          data-test="embedding-reindex"
        >
          <RefreshCw className="size-4" aria-hidden />
          Re-index now
        </Button>
        <Button size="sm" variant="ghost" onClick={() => forget.mutate()} disabled={running}>
          <Trash2 className="size-4" aria-hidden />
          Delete embeddings
        </Button>
      </div>
    </SettingsCard>
  );
}

function IndexProgress({
  running,
  done,
  total,
}: {
  running: boolean;
  done: number;
  total: number;
}) {
  if (!running) return null;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div className="flex flex-col gap-1" data-test="embedding-index-progress">
      <p className="text-sm text-muted-foreground">
        Indexing {done} of {total}…
      </p>
      <Progress value={percent} />
    </div>
  );
}
