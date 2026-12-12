/* A titled block on the Help pages, in the same card style as Settings. */
import type { ReactNode } from "react";

export function HelpSection({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <header className="flex flex-col gap-1">
        <p className="text-xs font-medium tracking-wide text-primary uppercase">{eyebrow}</p>
        <h2 className="text-lg font-semibold">{title}</h2>
        {description ? <p className="text-sm text-base-content/70">{description}</p> : null}
      </header>
      {children}
    </section>
  );
}
