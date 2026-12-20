/* The two server tiles (Cravfted cloud, your own server) and the live status of the one in use. */
import { storeStatusQueryOptions } from "@/modules/sync/store-status";
import { formatLocaleDateTime } from "@repo/utils/date-helpers";
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import type { ReactNode } from "react";

export function ServerOption({
  selected,
  active,
  icon,
  title,
  tag,
  description,
  url,
  onSelect,
  "data-test": dataTest,
}: {
  selected: boolean;
  active: boolean;
  icon: ReactNode;
  title: string;
  tag?: string;
  description: string;
  url?: string;
  onSelect: () => void;
  "data-test"?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      data-test={dataTest}
      className={`group relative flex flex-col gap-2 rounded-xl border-2 p-4 text-left transition-all ${
        selected
          ? "border-primary bg-primary/10 shadow-sm"
          : "border-border hover:border-primary/40 hover:bg-base-200"
      }`}
    >
      <span className="flex items-center gap-2.5">
        <span
          className={`grid size-8 shrink-0 place-items-center rounded-lg transition-colors ${
            selected ? "bg-primary text-primary-content" : "bg-base-200 text-base-content/70"
          }`}
        >
          {icon}
        </span>
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <span className="font-semibold">{title}</span>
          {tag ? (
            <span className="rounded-full bg-base-200 px-2 py-px text-[10px] font-medium uppercase tracking-wide text-base-content/60">
              {tag}
            </span>
          ) : null}
        </span>
        <span
          aria-hidden
          className={`grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors ${
            selected ? "border-primary bg-primary text-primary-content" : "border-border"
          }`}
        >
          {selected ? <Check className="size-3" strokeWidth={3} /> : null}
        </span>
      </span>
      <span className="text-sm text-base-content/70">{description}</span>
      {url ? (
        <span className="truncate font-mono text-xs text-base-content/50" title={url}>
          {url}
        </span>
      ) : null}
      {active ? <ActiveStatus /> : null}
    </button>
  );
}

/** Live health of the server in use, from the store's 5-second status poll. */
function ActiveStatus() {
  const { data: status } = useQuery(storeStatusQueryOptions);
  let tone = "bg-base-content/30";
  let label = "In use · not synced yet";
  if (status?.lastError) {
    tone = "bg-error";
    label = "In use · can't reach it right now";
  } else if (status?.lastSyncAt) {
    tone = "bg-success";
    label = `In use · synced ${formatLocaleDateTime(status.lastSyncAt)}`;
  }
  return (
    <span className="mt-1 flex items-center gap-2 border-t border-border/60 pt-2 text-xs font-medium">
      <span className="relative flex size-2">
        {tone === "bg-success" ? (
          <span
            className={`absolute inline-flex size-full animate-ping rounded-full ${tone} opacity-60`}
          />
        ) : null}
        <span className={`relative inline-flex size-2 rounded-full ${tone}`} />
      </span>
      <span className="text-base-content/80">{label}</span>
    </span>
  );
}
