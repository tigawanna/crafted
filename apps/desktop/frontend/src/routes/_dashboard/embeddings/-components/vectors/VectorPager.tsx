/* Previous / next with "51–100 of 340". Hidden when everything fits. */
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function VectorPager({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (next: { page: number }) => void;
}) {
  if (total <= pageSize) return null;
  const first = page * pageSize + 1;
  const last = Math.min(total, first + pageSize - 1);
  return (
    <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
      <span className="tabular-nums">
        {first}–{last} of {total}
      </span>
      <Button
        variant="outline"
        size="icon-sm"
        disabled={page === 0}
        onClick={() => onPageChange({ page: page - 1 })}
        aria-label="Previous page"
        data-test="embeddings-vectors-prev"
      >
        <ChevronLeft className="size-4" />
      </Button>
      <Button
        variant="outline"
        size="icon-sm"
        disabled={last >= total}
        onClick={() => onPageChange({ page: page + 1 })}
        aria-label="Next page"
        data-test="embeddings-vectors-next"
      >
        <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}
