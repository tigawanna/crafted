import type { ReactNode } from "react";

interface SettingsCardProps {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  id?: string;
}

export function SettingsCard({ eyebrow, title, description, children, id }: SettingsCardProps) {
  return (
    <section id={id} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <header className="flex flex-col gap-1">
        <p className="text-xs font-medium uppercase tracking-wide text-primary">{eyebrow}</p>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-sm text-base-content/70">{description}</p>
      </header>
      {children}
    </section>
  );
}
