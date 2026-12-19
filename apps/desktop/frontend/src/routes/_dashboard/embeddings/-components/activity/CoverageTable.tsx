/* How much of each collection has a vector for the active model, the
   re-index schedule, and the reset button. */
import { Progress } from "@/components/ui/progress";
import type { IndexStatus } from "@/modules/embeddings/embeddings-client";
import { embeddingCountsQueryOptions } from "@/modules/embeddings/queries";
import { formatLocaleDateTime } from "@repo/utils/date-helpers";
import { useQuery } from "@tanstack/react-query";
import { Heading } from "./Heading";
import { ForgetVectorsButton } from "./ForgetVectorsButton";

/** Go re-indexes everything this often (indexer.go ReindexEvery). */
const REINDEX_EVERY_MS = 14 * 24 * 60 * 60 * 1000;

export function CoverageTable({ status }: { status: IndexStatus | undefined }) {
  const counts = useQuery(embeddingCountsQueryOptions);
  const rows = counts.data ?? [];
  const embedded = rows.reduce((sum, row) => sum + row.embedded, 0);
  const total = rows.reduce((sum, row) => sum + row.rows, 0);
  const last = status?.lastFullRun ?? 0;
  return (
    <div className="flex flex-col gap-2" data-test="embedding-index">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading>Indexed</Heading>
        <ForgetVectorsButton disabled={status?.running === true} />
      </div>
      <p className="text-sm text-muted-foreground">
        <span className="tabular-nums text-base-content">{embedded}</span> of{" "}
        <span className="tabular-nums">{total}</span> rows searchable by meaning. Vectors stay on
        this device and never sync.
      </p>
      <table className="w-full text-sm" data-test="embedding-counts">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b border-base-content/10">
            <th className="py-1.5 text-left font-normal">Collection</th>
            <th className="w-1/3 py-1.5 font-normal" aria-label="Coverage" />
            <th className="py-1.5 text-right font-normal">Indexed</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.collection} className="border-b border-base-content/5 last:border-b-0">
              <td className="py-1.5">{row.label}</td>
              <td className="py-1.5 pr-4">
                <Progress
                  value={row.rows > 0 ? (row.embedded / row.rows) * 100 : 0}
                  className="h-1"
                />
              </td>
              <td className="py-1.5 text-right tabular-nums text-muted-foreground">
                {row.embedded} / {row.rows}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-muted-foreground">
        {last > 0
          ? `Last full re-index ${formatLocaleDateTime(last)}; next ${formatLocaleDateTime(last + REINDEX_EVERY_MS)}. Edits are indexed as you make them.`
          : "Not fully indexed yet. Edits are indexed as you make them."}
      </p>
    </div>
  );
}
