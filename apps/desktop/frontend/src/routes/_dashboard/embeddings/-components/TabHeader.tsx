/* The title and one-line description at the top of every Embeddings tab,
   styled as in Tangerine so both apps read the same. Blocks inside a tab
   keep the small uppercase label (activity/Heading.tsx). `action` sits on
   the right, e.g. the models folder button. */
import type { ReactNode } from "react";

export function TabHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h2 className="font-medium text-lg">{title}</h2>
        <p className="text-sm text-base-content/60">{description}</p>
      </div>
      {action}
    </div>
  );
}
