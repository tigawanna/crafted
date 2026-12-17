/* Desktop dashboard home: the shared recent-résumés widget, and a search
   button that opens the app-wide Ctrl+K palette (words and meaning). */
import { openDashboardAssistant } from "@/components/ai/hooks/use-dashboard-assistant";
import { RecentResumes } from "@/components/dashboard-home/RecentResumes";
import { WhiskersIcon } from "@/components/icon/WhiskersIcon";
import { desktopDbPersists } from "@/data-access-layer/app-db/open-desktop-db";
import { openPalette } from "@/modules/global-search/palette-store";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useEffect } from "react";
import { AccountCard } from "./AccountCard";

const routeApi = getRouteApi("/_dashboard/");

export function DashboardHome() {
  const { q } = routeApi.useSearch();
  const navigate = useNavigate();
  // Old links (and web habits) put the query in ?q=: hand it to the palette.
  useEffect(() => {
    if (q === undefined) return;
    openPalette({ query: q });
    void navigate({ to: "/", search: {}, replace: true });
  }, [q, navigate]);
  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-8 px-[5%]"
      data-test="desktop-dashboard"
    >
      <div className="flex items-center justify-center gap-3">
        <WhiskersIcon className="size-9 shrink-0 text-primary" aria-hidden />
        <h1 className="text-3xl text-muted-foreground">Let's get crafting</h1>
        <button
          type="button"
          onClick={() => openPalette()}
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-base-content/15 bg-primary/10 text-muted-foreground shadow-sm"
          aria-label="Search across your library"
          data-test="dashboard-search-trigger"
        >
          <Search className="size-5" aria-hidden />
        </button>
      </div>
      <AccountCard />
      {desktopDbPersists() ? null : (
        <p className="rounded-box border border-warning/40 bg-warning/10 px-4 py-2 text-sm">
          Desktop data lives in memory for now and is cleared when you quit.
        </p>
      )}
      <RecentResumes
        onStartFromJob={() => openDashboardAssistant({ fresh: true })}
        onCreateFromScratch={() =>
          openDashboardAssistant({
            fresh: true,
            send: true,
            prompt:
              "I have no résumé here yet. Make a starter résumé now, then ask me how to improve it.",
          })
        }
      />
    </div>
  );
}
