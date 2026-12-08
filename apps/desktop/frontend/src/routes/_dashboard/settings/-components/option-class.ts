/** Shared tile styling for theme options; the selected tile gets a strong primary wash. */
export function optionClass({ selected }: { selected: boolean }): string {
  const base = "flex cursor-pointer flex-col gap-1 rounded-lg border-2 p-3 transition-colors";
  return selected
    ? `${base} border-primary bg-primary/40 shadow-sm`
    : `${base} border-border hover:bg-base-200`;
}
