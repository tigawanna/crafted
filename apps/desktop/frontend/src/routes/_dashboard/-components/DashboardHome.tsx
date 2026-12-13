/* Desktop dashboard home: the shared recent-résumés widget and library search over the desktop AppDb, matching web's home. */
import { openDashboardAssistant } from "@/components/ai/hooks/use-dashboard-assistant";
import { RecentResumes } from "@/components/dashboard-home/RecentResumes";
import { DashboardSearch } from "@/components/dashboard-home/search/DashboardSearch";
import { desktopDbPersists } from "@/data-access-layer/app-db/open-desktop-db";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { AccountCard } from "./AccountCard";

const routeApi = getRouteApi("/_dashboard/");

export function DashboardHome() {
  const { q } = routeApi.useSearch();
  const navigate = useNavigate();
  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-8 px-[5%]"
      data-test="desktop-dashboard"
    >
      <div className="flex items-center justify-center gap-3">
        <h1 className="text-3xl text-muted-foreground">Let's get crafting</h1>
        <DashboardSearch
          query={q}
          onQueryChange={({ query }) => {
            void navigate({
              to: "/",
              search: query === undefined ? {} : { q: query },
              replace: true,
            });
          }}
        />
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
