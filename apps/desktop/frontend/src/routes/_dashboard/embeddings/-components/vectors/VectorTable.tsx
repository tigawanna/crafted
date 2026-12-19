/* The page of stored vectors. A row whose source still exists links to it,
   the same place search by meaning would open. */
import { Badge } from "@/components/ui/badge";
import type { StoredVector } from "@/modules/embeddings/embeddings-client";
import { formatLocaleDateTime } from "@repo/utils/date-helpers";
import { useNavigate } from "@tanstack/react-router";
import { VectorCell } from "./VectorCell";

export function VectorTable({
  rows,
  includeVectors,
  loading,
}: {
  rows: StoredVector[];
  includeVectors: boolean;
  loading: boolean;
}) {
  const columns = includeVectors ? 6 : 5;
  return (
    <div className="overflow-x-auto rounded-lg ring-1 ring-base-content/10 ring-inset">
      <table className="w-full text-left text-sm" data-test="embeddings-vectors-table">
        <thead className="bg-base-content/5 text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-normal">Row</th>
            <th className="px-3 py-2 font-normal">Collection</th>
            <th className="px-3 py-2 font-normal">Model</th>
            <th className="px-3 py-2 text-right font-normal">Dims</th>
            <th className="px-3 py-2 font-normal">Embedded</th>
            {includeVectors ? <th className="px-3 py-2 font-normal">Values</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={`${row.collection}:${row.key}`}
              className="border-t border-base-content/5 align-top"
            >
              <td className="max-w-xs truncate px-3 py-2">
                <RowTitle row={row} />
              </td>
              <td className="px-3 py-2 text-muted-foreground">{row.label}</td>
              <td className="px-3 py-2">
                <Badge variant="secondary">{row.model}</Badge>
              </td>
              <td className="px-3 py-2 text-right tabular-nums">{row.dims}</td>
              <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                {formatLocaleDateTime(row.embeddedAt)}
              </td>
              {includeVectors ? (
                <td className="px-3 py-2">
                  <VectorCell vector={row.vector} />
                </td>
              ) : null}
            </tr>
          ))}
          <EmptyRow loading={loading} empty={rows.length === 0} columns={columns} />
        </tbody>
      </table>
    </div>
  );
}

function RowTitle({ row }: { row: StoredVector }) {
  // Go builds the route as a plain string (internal/embeddings/collections.go),
  // so it goes through navigate({ href }), as search hits in the palette do.
  const navigate = useNavigate();
  const href = row.route;
  if (!href) return <span title={row.key}>{row.title}</span>;
  return (
    <button
      type="button"
      className="max-w-full truncate text-left hover:underline"
      title={row.title}
      onClick={() => void navigate({ href })}
      data-test="embeddings-vector-open"
    >
      {row.title}
    </button>
  );
}

function EmptyRow({
  loading,
  empty,
  columns,
}: {
  loading: boolean;
  empty: boolean;
  columns: number;
}) {
  if (!loading && !empty) return null;
  return (
    <tr>
      <td className="px-3 py-6 text-muted-foreground" colSpan={columns}>
        {loading ? "Loading stored vectors…" : "Nothing stored for this filter yet."}
      </td>
    </tr>
  );
}
