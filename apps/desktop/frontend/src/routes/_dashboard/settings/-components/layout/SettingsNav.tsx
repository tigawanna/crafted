/* Left rail, VS Code style: a filter box over the category list. */
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { SETTINGS_CATEGORIES, type SettingsCategoryId } from "./settings-sections";

type SettingsNavProps = {
  active: SettingsCategoryId;
  query: string;
  onQueryChange: (next: { query: string }) => void;
  /** Runs on every category click, including the one already open (its hash doesn't change). */
  onSelect: () => void;
};

export function SettingsNav({ active, query, onQueryChange, onSelect }: SettingsNavProps) {
  const searching = query.trim().length > 0;
  return (
    <nav
      className="flex w-60 shrink-0 flex-col gap-3 border-r border-primary/15 bg-primary/5 p-3"
      aria-label="Settings categories"
    >
      <label className="flex items-center gap-2 rounded-md border border-primary/20 bg-base-100/50 px-2.5 py-1.5 text-sm focus-within:border-primary/60">
        <Search className="size-3.5 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange({ query: e.target.value })}
          placeholder="Search settings"
          className="w-full bg-transparent outline-none placeholder:text-muted-foreground"
          data-test="desktop-settings-search"
        />
      </label>
      <ul className="flex flex-col gap-0.5">
        {SETTINGS_CATEGORIES.map((category) => (
          <li key={category.id}>
            <Link
              to="/settings"
              hash={category.id}
              onClick={() => {
                onQueryChange({ query: "" });
                onSelect();
              }}
              className={cn(
                "group flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors",
                !searching && active === category.id
                  ? "bg-base-100/70 font-medium text-primary shadow-xs"
                  : "text-muted-foreground hover:bg-base-100/40 hover:text-base-content",
              )}
              data-test={`desktop-settings-nav-${category.id}`}
            >
              <category.icon
                className={cn(
                  "size-4 transition-colors",
                  !searching && active === category.id
                    ? "text-primary"
                    : "group-hover:text-primary",
                )}
                strokeWidth={1.75}
                aria-hidden
              />
              {category.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
