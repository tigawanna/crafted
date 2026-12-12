/* One row in the local data list: tinted icon, title and hint, trailing action. */
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/utils";

type BackupActionRowProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  action: ReactNode;
  tone?: "default" | "danger";
};

export function BackupActionRow({
  icon: Icon,
  title,
  description,
  action,
  tone = "default",
}: BackupActionRowProps) {
  const danger = tone === "danger";
  return (
    <div
      className={cn(
        "flex items-center gap-4 px-4 py-3.5 transition-colors",
        danger ? "hover:bg-destructive/5" : "hover:bg-muted/40",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset",
          danger
            ? "bg-destructive/10 text-destructive ring-destructive/20"
            : "bg-primary/10 text-primary ring-primary/15",
        )}
      >
        <Icon className="size-4" strokeWidth={1.75} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className={cn("text-sm font-medium", danger && "text-destructive")}>{title}</p>
        <p className="text-muted-foreground text-xs leading-relaxed">{description}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  );
}
