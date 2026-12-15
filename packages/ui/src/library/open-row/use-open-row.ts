/* The row whose edit sheet is open, kept in the list's `open` URL search param
   (eventSourcedListSearchSchema). Opening a row by hand sets it and closing
   clears it, so a search hit only has to link to `/notes?open=<id>`. The row
   is read from its collection, so it opens even when it isn't on this page. */
import type { Collection } from "@tanstack/db";
import { eq, useLiveQuery } from "@tanstack/react-db";
import { useNavigate, useSearch } from "@tanstack/react-router";

type OpenRowOptions<T extends { id: string }> = {
  collection: Collection<T, string>;
};

export function useOpenRow<T extends { id: string }>({ collection }: OpenRowOptions<T>) {
  const search = useSearch({ strict: false });
  const navigate = useNavigate();
  const openId = typeof search.open === "string" ? search.open : "";

  // Ids are unique, so this matches one row at most (none while openId is "").
  const { data: rows } = useLiveQuery(
    (query) => query.from({ row: collection }).where(({ row }) => eq(row.id, openId)),
    [openId],
  );

  function setEditing(row: T | null) {
    void navigate({
      to: ".",
      search: (prev: Record<string, unknown>) => ({ ...prev, open: row?.id }),
      // Closing replaces the entry, so Back doesn't reopen the sheet.
      replace: row === null,
    });
  }

  const editing: T | null = openId ? (rows[0] ?? null) : null;
  return { editing, setEditing };
}
