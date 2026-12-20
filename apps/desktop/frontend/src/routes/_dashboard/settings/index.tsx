import { createFileRoute, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ResetAppearanceButton } from "./-components/ResetAppearanceButton";
import { SettingsNav } from "./-components/layout/SettingsNav";
import {
  categoryForHash,
  matchSections,
  SETTINGS_CATEGORIES,
  SETTINGS_SECTIONS,
} from "./-components/layout/settings-sections";

export const Route = createFileRoute("/_dashboard/settings/")({
  component: SettingsPage,
});

/** Editor-style settings: a category rail on the left, one category's sections on the right.
    The URL hash picks the category (`#ai`) or a section inside one (`#sync-server`). */
function SettingsPage() {
  const hash = useLocation({ select: (location) => location.hash });
  const [query, setQuery] = useState("");
  const active = categoryForHash({ hash });
  const category = SETTINGS_CATEGORIES.find((c) => c.id === active) ?? SETTINGS_CATEGORIES[0];
  const searching = query.trim().length > 0;
  const sections = searching
    ? matchSections({ query })
    : SETTINGS_SECTIONS.filter((s) => s.category === active);

  const paneRef = useRef<HTMLDivElement>(null);

  // A category hash (`#ai`, `#sync`, or none) opens the pane at the top. Only a hash that
  // names a section and not a category (e.g. `#sync-server`) scrolls to that section.
  // Category ids win because some match a section id too (`ai`, `sync`).
  useEffect(() => {
    const isCategory = !hash || SETTINGS_CATEGORIES.some((c) => c.id === hash);
    if (isCategory) {
      paneRef.current?.scrollTo({ top: 0 });
      return;
    }
    document.getElementById(hash)?.scrollIntoView({ block: "start" });
  }, [hash]);

  return (
    <div className="flex h-full min-h-0 w-full" data-test="desktop-settings">
      <SettingsNav
        active={active}
        query={query}
        onQueryChange={({ query }) => setQuery(query)}
        onSelect={() => paneRef.current?.scrollTo({ top: 0 })}
      />
      <div ref={paneRef} className="min-w-0 flex-1 overflow-y-auto">
        <div className="flex w-full max-w-4xl flex-col px-8 py-6">
          <header className="flex items-end justify-between gap-4 border-b border-base-content/10 pb-4">
            <div>
              <h1 className="text-2xl font-semibold">
                {searching ? "Search results" : category.label}
              </h1>
              <p className="text-sm text-muted-foreground">
                {searching
                  ? `${sections.length} matching ${sections.length === 1 ? "section" : "sections"}`
                  : category.description}
              </p>
            </div>
            {!searching && active === "appearance" ? (
              <ResetAppearanceButton dataTest="desktop-settings-reset" />
            ) : null}
          </header>
          {sections.map((section) => (
            <section.Component key={section.id} />
          ))}
          {searching && sections.length === 0 ? (
            <p className="py-8 text-sm text-muted-foreground">No settings match “{query}”.</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
