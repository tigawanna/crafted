/* Grid of library collections with live row counts, linking to the shared library routes. */
import { cn } from "@/lib/utils";
import { useAppDb } from "@repo/app-db/react";
import { count, useLiveQuery } from "@tanstack/react-db";
import { Link } from "@tanstack/react-router";
import { libraryLinks as defaultLinks, type LibraryLink } from "./library-links";

type LibraryQuickLinksProps = {
  items?: readonly LibraryLink[];
};

const tileClassName = cn(
  "border-border bg-base-200/60 hover:border-primary/45 hover:bg-base-200",
  "focus-visible:ring-primary/50 group flex h-full items-center gap-3 rounded-xl border px-3.5 py-3.5",
  "transition-[border-color,background-color,transform] duration-150 ease-out",
  "hover:-translate-y-px focus-visible:ring-2 focus-visible:outline-none",
);

function useCollectionCount({ collection }: { collection: LibraryLink["collection"] }) {
  const db = useAppDb();
  const { data } = useLiveQuery(
    (q) =>
      q.from({ row: db.collections[collection] }).select(({ row }) => ({ total: count(row.id) })),
    [collection],
  );
  return data?.[0]?.total ?? 0;
}

function LibraryQuickLinkTile({ item }: { item: LibraryLink }) {
  const total = useCollectionCount({ collection: item.collection });
  const Icon = item.icon;
  return (
    <Link to={item.href} className={tileClassName} data-test={`library-link-${item.collection}`}>
      <span className="bg-primary/12 text-primary grid size-10 shrink-0 place-items-center rounded-lg">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="text-foreground block truncate text-sm font-medium">{item.title}</span>
        <span className="text-muted-foreground text-xs">Open collection</span>
      </span>
      <span className="text-foreground shrink-0 text-xl font-semibold tabular-nums tracking-tight">
        {total}
      </span>
    </Link>
  );
}

export function LibraryQuickLinks({ items = defaultLinks }: LibraryQuickLinksProps) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2" data-test="library-quick-links">
      {items.map((item) => (
        <li key={item.href} className="min-w-0">
          <LibraryQuickLinkTile item={item} />
        </li>
      ))}
    </ul>
  );
}
