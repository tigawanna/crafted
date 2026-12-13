/* Desktop dashboard home: the shared recent-résumés widget over the desktop AppDb, matching web's home. */
import { openDashboardAssistant } from "@/components/ai/hooks/use-dashboard-assistant";
import { RecentResumes } from "@/components/dashboard-home/RecentResumes";
import { desktopDbPersists } from "@/data-access-layer/app-db/open-desktop-db";
import { AccountCard } from "./AccountCard";

export function DashboardHome() {
  return (
    <div className="flex w-full flex-col gap-8" data-test="desktop-dashboard">
      <h1 className="text-3xl text-muted-foreground">Let's get crafting</h1>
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
