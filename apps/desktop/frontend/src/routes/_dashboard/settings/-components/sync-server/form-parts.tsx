/* Small building blocks of the custom-server form: numbered steps and the auth choice tiles. */
import type { ReactNode } from "react";

export function FormStep({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="grid grid-cols-[1.5rem_1fr] gap-x-3 gap-y-3">
      <span className="grid size-6 place-items-center rounded-full border border-primary/40 bg-primary/10 text-xs font-semibold text-primary">
        {number}
      </span>
      <h3 className="self-center text-sm font-semibold">{title}</h3>
      <div className="col-start-2 flex flex-col gap-3">{children}</div>
    </section>
  );
}

export function AuthChoice({
  selected,
  icon,
  title,
  description,
  onSelect,
}: {
  selected: boolean;
  icon: ReactNode;
  title: string;
  description: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex gap-3 rounded-lg border p-3 text-left transition-colors ${
        selected
          ? "border-primary bg-primary/10"
          : "border-border hover:border-primary/40 hover:bg-base-200"
      }`}
    >
      <span className={`mt-0.5 shrink-0 ${selected ? "text-primary" : "text-base-content/50"}`}>
        {icon}
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-medium">{title}</span>
        <span className="text-xs text-base-content/60">{description}</span>
      </span>
    </button>
  );
}
