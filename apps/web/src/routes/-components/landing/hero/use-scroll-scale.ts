import { useEffect, type RefObject } from "react";

/**
 * Writes `--scroll-scale` on the node: `from` at the top of the page, growing
 * to 1 once the page has scrolled `distance` viewport heights. The value is
 * set on the element directly (no React state), so scrolling never re-renders.
 * Reduced motion pins it at 1.
 */
export function useScrollScale({
  ref,
  from = 0.8,
  distance = 0.75,
}: {
  ref: RefObject<HTMLElement | null>;
  from?: number;
  distance?: number;
}) {
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    const update = () => {
      frame = 0;
      const raw = window.scrollY / (window.innerHeight * distance);
      const progress = reducedMotion.matches ? 1 : Math.min(1, Math.max(0, raw));
      node.style.setProperty("--scroll-scale", String(from + (1 - from) * progress));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    reducedMotion.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reducedMotion.removeEventListener("change", schedule);
    };
  }, [ref, from, distance]);
}
