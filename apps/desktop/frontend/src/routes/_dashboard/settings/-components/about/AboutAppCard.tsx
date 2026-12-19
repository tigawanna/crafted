/* Settings → About, first section: what CraVfted is and the problem it
   solves, for someone who installed it without quite knowing why. The copy
   lives in @repo/isomorphic/product so the web app can show the same words.
   Plain icons beside each highlight, nothing behind them. */
import { PRODUCT_ABOUT, type ProductHighlight } from "@repo/isomorphic/product";
import { FileCheck2, HardDrive, MessagesSquare, Network, type LucideIcon } from "lucide-react";

const HIGHLIGHT_ICONS: Record<ProductHighlight["id"], LucideIcon> = {
  graph: Network,
  tailored: FileCheck2,
  answers: MessagesSquare,
  local: HardDrive,
};

export function AboutAppCard() {
  return (
    <section
      id="about-app"
      className="flex scroll-mt-4 flex-col gap-6 border-b border-base-content/10 py-6"
      data-test="settings-about-app"
    >
      <header className="flex flex-col gap-2">
        <h2 className="text-3xl font-semibold tracking-tight">{PRODUCT_ABOUT.name}</h2>
        <p className="text-xl text-primary">{PRODUCT_ABOUT.tagline}</p>
      </header>
      <div className="flex max-w-2xl flex-col gap-3 text-base leading-relaxed">
        <p>{PRODUCT_ABOUT.summary}</p>
        <p className="text-base-content/70">{PRODUCT_ABOUT.problem}</p>
      </div>
      <ul className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
        {PRODUCT_ABOUT.highlights.map((highlight) => {
          const Icon = HIGHLIGHT_ICONS[highlight.id];
          return (
            <li key={highlight.id} className="flex gap-3">
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <div className="flex flex-col gap-1">
                <h3 className="font-medium">{highlight.title}</h3>
                <p className="text-sm text-base-content/70">{highlight.body}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
