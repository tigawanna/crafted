/* Loaded rows as a table or a card grid, with row actions. */
import type { ResumeContact } from "@repo/app-db/schemas";
import { Contact } from "lucide-react";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { LibraryEntityCard, LibraryEntityCardGrid } from "@/components/library/LibraryEntityCard";
import { ResponsiveEntityTable } from "@/components/library/ResponsiveEntityTable";
import { RowActionButtons } from "@/components/library/RowActionButtons";
import { TruncatedWithTooltip } from "@/components/library/TruncatedWithTooltip";

type ContactListItemsProps = {
  items: ResumeContact[];
  tableView: boolean;
  onEdit: (row: ResumeContact) => void;
  onDelete: (id: string) => void;
};

export function ContactListItems({ items, tableView, onEdit, onDelete }: ContactListItemsProps) {
  return tableView ? (
    <ResponsiveEntityTable
      rows={items}
      defaultSortBy="updatedAt"
      tableClassName="table-fixed"
      columns={[
        {
          id: "value",
          header: "Value",
          headClassName: "w-[30%]",
          className: "max-w-0 w-[30%]",
          cell: (row) => (
            <span className="block truncate font-medium">{row.value || "Untitled contact"}</span>
          ),
        },
        {
          id: "type",
          header: "Type",
          headClassName: "w-[16%]",
          className: "w-[16%] whitespace-nowrap",
          cell: (row) =>
            row.type ? (
              <TruncatedWithTooltip text={row.type} />
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        },
        {
          id: "label",
          header: "Label",
          sortable: false,
          hideOnMobile: true,
          className: "max-w-0",
          cell: (row) =>
            row.label ? (
              <TruncatedWithTooltip text={row.label} />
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
      mobileTitle={(row) => row.value || "Untitled contact"}
      mobileSubtitle={(row) => row.type}
      dataTest="contacts-table"
      actions={(row) => (
        <RowActionButtons onEdit={() => onEdit(row)} onDelete={() => onDelete(row.id)} />
      )}
    />
  ) : (
    <LibraryEntityCardGrid dataTest="contacts-table">
      {items.map((row) => (
        <LibraryEntityCard
          key={row.id}
          id={row.id}
          icon={Contact}
          title={row.value}
          subtitle={row.type}
          body={row.label}
          sortOrder={row.sortOrder}
          updatedAt={row.updatedAt}
          onEdit={() => onEdit(row)}
          onDelete={() => onDelete(row.id)}
        />
      ))}
    </LibraryEntityCardGrid>
  );
}
