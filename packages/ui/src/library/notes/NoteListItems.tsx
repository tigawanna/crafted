/* Loaded notes as a table or a card grid, with edit and delete actions. */
import type { ResumeNote } from "@repo/app-db/schemas";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { Notebook } from "lucide-react";
import { LibraryEntityCard, LibraryEntityCardGrid } from "../LibraryEntityCard";
import { ResponsiveEntityTable } from "../ResponsiveEntityTable";
import { RowActionButtons } from "../RowActionButtons";
import { TruncatedWithTooltip } from "../TruncatedWithTooltip";

type NoteListItemsProps = {
  items: ResumeNote[];
  tableView: boolean;
  onEdit: (row: ResumeNote) => void;
  onDelete: (id: string) => void;
};

export function NoteListItems({ items, tableView, onEdit, onDelete }: NoteListItemsProps) {
  if (!tableView) {
    return (
      <LibraryEntityCardGrid dataTest="notes-table">
        {items.map((row) => (
          <LibraryEntityCard
            key={row.id}
            id={row.id}
            icon={Notebook}
            title={row.label || "Notes"}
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

  return (
    <ResponsiveEntityTable
      rows={items}
      defaultSortBy="updatedAt"
      tableClassName="table-fixed"
      columns={[
        {
          id: "label",
          header: "Label",
          headClassName: "w-[24%]",
          className: "max-w-0 w-[24%]",
          cell: (row) => <span className="block truncate font-medium">{row.label || "Notes"}</span>,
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
      mobileTitle={(row) => row.label || "Notes"}
      mobileSubtitle={(row) => row.text}
      dataTest="notes-table"
      actions={(row) => (
        <RowActionButtons onEdit={() => onEdit(row)} onDelete={() => onDelete(row.id)} />
      )}
    />
  );
}
