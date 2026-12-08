/* Desktop dashboard home: shared résumé and library widgets over the desktop AppDb. */
import { LibraryQuickLinks } from "@/components/dashboard-home/LibraryQuickLinks";
import { RecentResumes } from "@/components/dashboard-home/RecentResumes";
import { desktopDbPersists } from "@/data-access-layer/app-db/open-desktop-db";
import { AccountCard } from "./AccountCard";

export function DashboardHome() {
  return (
    <div className="flex w-full flex-col gap-8" data-test="desktop-dashboard">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="text-3xl text-muted-foreground">Let's get crafting</h1>
        <div className="w-full max-w-sm">
          <AccountCard />
        </div>
      </header>
      {desktopDbPersists() ? null : (
        <p className="rounded-box border border-warning/40 bg-warning/10 px-4 py-2 text-sm">
          Desktop data lives in memory for now and is cleared when you quit.
        </p>
      )}
      <RecentResumes />
      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-tight">Library</h2>
        <LibraryQuickLinks />
      </section>
    </div>
  );
}
