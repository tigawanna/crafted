import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

type RevealFrom = "up" | "left" | "right" | "zoom";

/** Where the content starts before it settles. Small offsets plus a soft blur. */
const HIDDEN: Record<RevealFrom, string> = {
  up: "translate-y-10",
  left: "-translate-x-12",
  right: "translate-x-12",
  zoom: "translate-y-6 scale-[0.94]",
};

/**
 * Moves, sharpens and fades its children into place the first time they
 * scroll into view, then stays put. `delay` (ms) staggers siblings. Reduced
 * motion shows the content at once.
 */
export function Reveal({
  from = "up",
  delay = 0,
  className,
  children,
}: {
  from?: RevealFrom;
  delay?: number;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={cn(
        "transition-[opacity,translate,scale,filter] duration-900 ease-[cubic-bezier(0.22,1,0.36,1)]",
        "motion-reduce:translate-0 motion-reduce:scale-100 motion-reduce:opacity-100 motion-reduce:blur-none motion-reduce:transition-none",
        visible
          ? "translate-0 scale-100 opacity-100 blur-none"
          : cn("opacity-0 blur-xs", HIDDEN[from]),
        className,
      )}
    >
      {children}
    </div>
  );
}
