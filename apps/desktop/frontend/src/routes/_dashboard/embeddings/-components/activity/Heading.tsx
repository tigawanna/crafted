/* The small uppercase label over each block of the Activity tab. */
export function Heading({ children }: { children: string }) {
  return (
    <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
      {children}
    </h3>
  );
}
