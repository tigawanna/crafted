/* Loaded rows as a table or a card grid, with row actions. */
import type { ResumeTalk } from "@repo/app-db/schemas";
import { Mic } from "lucide-react";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { LibraryEntityCard, LibraryEntityCardGrid } from "@/components/library/LibraryEntityCard";
import { ResponsiveEntityTable } from "@/components/library/ResponsiveEntityTable";
import { RowActionButtons } from "@/components/library/RowActionButtons";
import { TruncatedWithTooltip } from "@/components/library/TruncatedWithTooltip";
import { parseTalkLinks } from "./talk-links";

type TalkListItemsProps = {
  items: ResumeTalk[];
  tableView: boolean;
  onEdit: (row: ResumeTalk) => void;
  onDelete: (id: string) => void;
};

export function TalkListItems({ items, tableView, onEdit, onDelete }: TalkListItemsProps) {
  return tableView ? (
    <ResponsiveEntityTable
      rows={items}
      defaultSortBy="updatedAt"
      tableClassName="table-fixed"
      columns={[
        {
          id: "title",
          header: "Title",
          headClassName: "w-[26%]",
          className: "max-w-0 w-[26%]",
          cell: (row) => (
            <span className="block truncate font-medium">{row.title || "Untitled talk"}</span>
          ),
        },
        {
          id: "event",
          header: "Event",
          headClassName: "w-[20%]",
          className: "max-w-0 w-[20%]",
          cell: (row) =>
            row.event ? (
              <TruncatedWithTooltip text={row.event} />
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        },
        {
          id: "date",
          header: "Date",
          hideOnMobile: true,
          headClassName: "w-[12%]",
          className: "w-[12%] whitespace-nowrap",
          cell: (row) => (row.date ? formatLocaleDate(row.date) : "—"),
        },
        {
          id: "description",
          header: "Description",
          sortable: false,
          hideOnMobile: true,
          className: "max-w-0",
          cell: (row) => {
            const links = parseTalkLinks(row.links);
            const text = row.description || links.map((link) => link.label).join(" · ");
            return text ? (
              <TruncatedWithTooltip text={text} />
            ) : (
              <span className="text-muted-foreground">—</span>
            );
          },
        },
        {
          id: "updatedAt",
          header: "Updated",
          headClassName: "w-[14%]",
          className: "w-[14%] whitespace-nowrap",
          cell: (row) => formatLocaleDate(row.updatedAt),
        },
      ]}
      mobileTitle={(row) => row.title || "Untitled talk"}
      mobileSubtitle={(row) => row.event}
      dataTest="talks-table"
      actions={(row) => (
        <RowActionButtons onEdit={() => onEdit(row)} onDelete={() => onDelete(row.id)} />
      )}
    />
  ) : (
    <LibraryEntityCardGrid dataTest="talks-table">
      {items.map((row) => {
        const links = parseTalkLinks(row.links);
        return (
          <LibraryEntityCard
            key={row.id}
            id={row.id}
            icon={Mic}
            title={row.title}
            subtitle={row.event}
            dateRange={row.date}
            body={
              row.description || links.length > 0 ? (
                <>
                  {row.description ? <p className="line-clamp-2">{row.description}</p> : null}
                  {links.length > 0 ? (
                    <p className="mt-1 truncate">{links.map((link) => link.label).join(" · ")}</p>
                  ) : null}
                </>
              ) : undefined
            }
            sortOrder={row.sortOrder}
            updatedAt={row.updatedAt}
            onEdit={() => onEdit(row)}
            onDelete={() => onDelete(row.id)}
          />
        );
      })}
    </LibraryEntityCardGrid>
  );
}
