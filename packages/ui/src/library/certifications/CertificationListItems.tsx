/* Loaded rows as a table or a card grid, with row actions. */
import type { ResumeCertification } from "@repo/app-db/schemas";
import { Award } from "lucide-react";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { LibraryEntityCard, LibraryEntityCardGrid } from "@/components/library/LibraryEntityCard";
import { ResponsiveEntityTable } from "@/components/library/ResponsiveEntityTable";
import { RowActionButtons } from "@/components/library/RowActionButtons";
import { TruncatedWithTooltip } from "@/components/library/TruncatedWithTooltip";

type CertificationListItemsProps = {
  items: ResumeCertification[];
  tableView: boolean;
  onEdit: (row: ResumeCertification) => void;
  onDelete: (id: string) => void;
};

export function CertificationListItems({
  items,
  tableView,
  onEdit,
  onDelete,
}: CertificationListItemsProps) {
  return tableView ? (
    <ResponsiveEntityTable
      rows={items}
      defaultSortBy="updatedAt"
      tableClassName="table-fixed"
      columns={[
        {
          id: "name",
          header: "Name",
          headClassName: "w-[30%]",
          className: "max-w-0 w-[30%]",
          cell: (row) => (
            <span className="block truncate font-medium">
              {row.name || "Untitled certification"}
            </span>
          ),
        },
        {
          id: "issuer",
          header: "Issuer",
          headClassName: "w-[24%]",
          className: "max-w-0 w-[24%]",
          cell: (row) =>
            row.issuer ? (
              <TruncatedWithTooltip text={row.issuer} />
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        },
        {
          id: "date",
          header: "Date",
          headClassName: "w-[14%]",
          className: "w-[14%] whitespace-nowrap",
          cell: (row) => (row.date ? formatLocaleDate(row.date) : "—"),
        },
        {
          id: "updatedAt",
          header: "Updated",
          headClassName: "w-[14%]",
          className: "w-[14%] whitespace-nowrap",
          cell: (row) => formatLocaleDate(row.updatedAt),
        },
      ]}
      mobileTitle={(row) => row.name || "Untitled certification"}
      mobileSubtitle={(row) => row.issuer}
      dataTest="certifications-table"
      actions={(row) => (
        <RowActionButtons onEdit={() => onEdit(row)} onDelete={() => onDelete(row.id)} />
      )}
    />
  ) : (
    <LibraryEntityCardGrid dataTest="certifications-table">
      {items.map((row) => (
        <LibraryEntityCard
          key={row.id}
          id={row.id}
          icon={Award}
          title={row.name}
          subtitle={row.issuer}
          dateRange={row.date}
          sortOrder={row.sortOrder}
          updatedAt={row.updatedAt}
          onEdit={() => onEdit(row)}
          onDelete={() => onDelete(row.id)}
        />
      ))}
    </LibraryEntityCardGrid>
  );
}
