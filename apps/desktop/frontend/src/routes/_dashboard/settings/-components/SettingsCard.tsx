import type { ReactNode } from "react";

interface SettingsCardProps {
  title: string;
  description: string;
  children: ReactNode;
  id?: string;
}

/** One settings section: a quiet heading row over its controls, divided from the next by a rule. */
export function SettingsCard({ title, description, children, id }: SettingsCardProps) {
  return (
    <section
      id={id}
      className="flex scroll-mt-4 flex-col gap-4 border-b border-base-content/10 py-6 last:border-b-0"
    >
      <header className="flex flex-col gap-1">
        <h2 className="text-base font-medium">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>
      {children}
    </section>
  );
}
