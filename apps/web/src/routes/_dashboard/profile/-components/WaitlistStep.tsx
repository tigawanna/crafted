import { cn } from "@/lib/utils";
import { Check } from "lucide-react";
import type { ReactNode } from "react";

export function WaitlistStep({
  step,
  title,
  detail,
  done,
  active,
  action,
}: {
  step: number;
  title: string;
  detail: string;
  done: boolean;
  active: boolean;
  action: ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex items-start gap-3 rounded-xl px-3 py-2.5 ring-1",
        stepSurface({ done, active }),
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-transform duration-500 motion-reduce:transition-none",
          done || active ? "bg-primary text-primary-content" : "bg-base-200 text-muted-foreground",
          done && "motion-safe:rotate-360",
        )}
      >
        {done ? <Check className="size-3.5" strokeWidth={2.5} aria-hidden /> : step}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1">
          <span className="block text-sm font-medium">{title}</span>
          {action ? <span className="ml-auto">{action}</span> : null}
        </span>
        <span className="text-muted-foreground block text-xs leading-snug">{detail}</span>
      </span>
    </li>
  );
}

function stepSurface({ done, active }: { done: boolean; active: boolean }) {
  if (done) return "bg-base-100/80 ring-primary/25";
  if (active) return "bg-base-100/80 ring-primary/30";
  return "bg-base-100/50 ring-base-content/10";
}
