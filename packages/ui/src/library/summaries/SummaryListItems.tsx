/* Loaded rows as a table or a card grid, with row actions. */
import type { ResumeSummary } from "@repo/app-db/schemas";
import { StickyNote } from "lucide-react";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { LibraryEntityCard, LibraryEntityCardGrid } from "@/components/library/LibraryEntityCard";
import { ResponsiveEntityTable } from "@/components/library/ResponsiveEntityTable";
import { RowActionButtons } from "@/components/library/RowActionButtons";
import { TruncatedWithTooltip } from "@/components/library/TruncatedWithTooltip";

type SummaryListItemsProps = {
  items: ResumeSummary[];
  tableView: boolean;
  onEdit: (row: ResumeSummary) => void;
  onDelete: (id: string) => void;
};

export function SummaryListItems({ items, tableView, onEdit, onDelete }: SummaryListItemsProps) {
  return tableView ? (
    <ResponsiveEntityTable
      rows={items}
      defaultSortBy="updatedAt"
      tableClassName="table-fixed"
      columns={[
        {
          id: "title",
          header: "Summary",
          headClassName: "w-[14%]",
          className: "w-[14%] whitespace-nowrap",
          sortable: false,
          cell: () => <span className="font-medium">Summary</span>,
        },
        {
          id: "text",
          header: "Text",
          sortable: false,
          hideOnMobile: true,
          className: "max-w-0",
          cell: (row) =>
            row.text ? (
              <TruncatedWithTooltip text={row.text} />
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        },
        {
          id: "updatedAt",
          header: "Updated",
          headClassName: "w-[14%]",
          className: "w-[14%] whitespace-nowrap",
          cell: (row) => formatLocaleDate(row.updatedAt),
        },
      ]}
      mobileTitle={(row) => (row.text ? row.text.slice(0, 60) : "Summary")}
      dataTest="summaries-table"
      actions={(row) => (
        <RowActionButtons onEdit={() => onEdit(row)} onDelete={() => onDelete(row.id)} />
      )}
    />
  ) : (
    <LibraryEntityCardGrid dataTest="summaries-table">
      {items.map((row) => (
        <LibraryEntityCard
          key={row.id}
          id={row.id}
          icon={StickyNote}
          title="Summary"
          subtitle={row.text}
          sortOrder={row.sortOrder}
          updatedAt={row.updatedAt}
          onEdit={() => onEdit(row)}
          onDelete={() => onDelete(row.id)}
        />
      ))}
    </LibraryEntityCardGrid>
  );
}
