/* Pure geometry for the spikes timeline: where a moment sits across the
   chart (a percentage, so it stretches with the card) and how high a value
   sits inside its lane (pixels, so dots stay round). */

/** Total chart height in px. CPU is the upper lane, memory the lower. */
export const TIMELINE_HEIGHT = 160;

export type Lane = { top: number; bottom: number };

export const CPU_LANE: Lane = { top: 8, bottom: 74 };
export const MEMORY_LANE: Lane = { top: 94, bottom: 152 };

/** Minutes further apart than this were the app being closed: break the line. */
const GAP_MS = 5 * 60_000;

/** 0–100: how far `at` lies between `from` and `to`, clamped to the chart. */
export function xPercent({ at, from, to }: { at: number; from: number; to: number }) {
  if (to <= from) return 100;
  return Math.min(100, Math.max(0, ((at - from) / (to - from)) * 100));
}

/** Pixel y of `value` inside `lane`, where `top` is the lane's largest value. */
export function laneY({ value, top, lane }: { value: number; top: number; lane: Lane }) {
  const share = Math.min(value, top) / top;
  return lane.bottom - share * (lane.bottom - lane.top);
}

/** The lane's ceiling: the largest value with 10% headroom (at least 1). */
export function laneTop({ values }: { values: number[] }) {
  return Math.max(1, ...values) * 1.1;
}

/** Splits points into runs wherever two neighbours are more than 5 min apart. */
export function segments<T extends { at: number }>({ points }: { points: T[] }) {
  const runs: T[][] = [];
  let run: T[] = [];
  for (const point of points) {
    const previous = run.at(-1);
    if (previous && point.at - previous.at > GAP_MS) {
      runs.push(run);
      run = [];
    }
    run.push(point);
  }
  if (run.length > 0) runs.push(run);
  return runs;
}
