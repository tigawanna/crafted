/* Release notes from modules/changelog/releases.ts. Opening the page clears
   the "new" dot on the Help menu. */
import { CHANGELOG } from "@/modules/changelog/releases";
import { markChangelogSeen } from "@/modules/changelog/seen";
import { useEffect } from "react";

const GROUP_TONE = {
  Added: "text-success",
  Changed: "text-info",
  Fixed: "text-warning",
} as const;

export function WhatsNewPage() {
  useEffect(() => {
    markChangelogSeen();
  }, []);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4" data-test="desktop-whats-new-page">
      <header>
        <h1 className="text-2xl font-semibold">What&apos;s new</h1>
        <p className="text-sm text-base-content/70">What changed in each release</p>
      </header>
      {CHANGELOG.map((release) => (
        <article
          key={release.id}
          className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5"
          data-test="desktop-whats-new-release"
        >
          <header className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-xs font-medium tracking-wide text-primary uppercase">
                {release.label}
              </p>
              <h2 className="text-lg font-semibold">{release.headline}</h2>
            </div>
            <time dateTime={release.date} className="text-xs text-base-content/60">
              {release.date}
            </time>
          </header>
          {release.groups.map((group) => (
            <section key={group.title} className="grid gap-1.5">
              <h3 className={`text-sm font-semibold ${GROUP_TONE[group.title]}`}>{group.title}</h3>
              <ul className="grid list-disc gap-1 pl-5 text-sm text-base-content/80">
                {group.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </article>
      ))}
    </div>
  );
}
