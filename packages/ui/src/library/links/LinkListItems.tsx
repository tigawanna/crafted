/* Loaded rows as a table or a card grid, with row actions. */
import type { ResumeLink } from "@repo/app-db/schemas";
import { Link } from "lucide-react";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { LibraryEntityCard, LibraryEntityCardGrid } from "@/components/library/LibraryEntityCard";
import { ResponsiveEntityTable } from "@/components/library/ResponsiveEntityTable";
import { RowActionButtons } from "@/components/library/RowActionButtons";
import { TruncatedWithTooltip } from "@/components/library/TruncatedWithTooltip";

type LinkListItemsProps = {
  items: ResumeLink[];
  tableView: boolean;
  onEdit: (row: ResumeLink) => void;
  onDelete: (id: string) => void;
};

export function LinkListItems({ items, tableView, onEdit, onDelete }: LinkListItemsProps) {
  return tableView ? (
    <ResponsiveEntityTable
      rows={items}
      defaultSortBy="updatedAt"
      tableClassName="table-fixed"
      columns={[
        {
          id: "label",
          header: "Label",
          headClassName: "w-[30%]",
          className: "max-w-0 w-[30%]",
          cell: (row) => (
            <span className="block truncate font-medium">{row.label || "Untitled link"}</span>
          ),
        },
        {
          id: "url",
          header: "URL",
          headClassName: "w-[30%]",
          className: "max-w-0 w-[30%]",
          cell: (row) =>
            row.url ? (
              <TruncatedWithTooltip text={row.url} />
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        },
        {
          id: "icon",
          header: "Icon",
          sortable: false,
          hideOnMobile: true,
          headClassName: "w-[12%]",
          className: "w-[12%] whitespace-nowrap",
          cell: (row) => (row.icon ? row.icon : <span className="text-muted-foreground">—</span>),
        },
        {
          id: "updatedAt",
          header: "Updated",
          headClassName: "w-[14%]",
          className: "w-[14%] whitespace-nowrap",
          cell: (row) => formatLocaleDate(row.updatedAt),
        },
      ]}
      mobileTitle={(row) => row.label || "Untitled link"}
      mobileSubtitle={(row) => row.url}
      dataTest="links-table"
      actions={(row) => (
        <RowActionButtons onEdit={() => onEdit(row)} onDelete={() => onDelete(row.id)} />
      )}
    />
  ) : (
    <LibraryEntityCardGrid dataTest="links-table">
      {items.map((row) => (
        <LibraryEntityCard
          key={row.id}
          id={row.id}
          icon={Link}
          title={row.label}
          subtitle={row.url}
          sortOrder={row.sortOrder}
          updatedAt={row.updatedAt}
          onEdit={() => onEdit(row)}
          onDelete={() => onDelete(row.id)}
        />
      ))}
    </LibraryEntityCardGrid>
  );
}
