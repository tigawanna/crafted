import { describe, expect, it } from "vite-plus/test";
import { CPU_LANE, laneTop, laneY, segments, xPercent } from "./timeline-scale";

describe("spikes timeline scale", () => {
  it("places moments across the range and clamps outside it", () => {
    expect(xPercent({ at: 150, from: 100, to: 200 })).toBe(50);
    expect(xPercent({ at: 50, from: 100, to: 200 })).toBe(0);
    expect(xPercent({ at: 250, from: 100, to: 200 })).toBe(100);
  });

  it("maps values bottom-up inside a lane", () => {
    expect(laneY({ value: 0, top: 100, lane: CPU_LANE })).toBe(CPU_LANE.bottom);
    expect(laneY({ value: 100, top: 100, lane: CPU_LANE })).toBe(CPU_LANE.top);
    expect(laneY({ value: 500, top: 100, lane: CPU_LANE })).toBe(CPU_LANE.top);
    expect(laneTop({ values: [] })).toBeCloseTo(1.1);
  });

  it("breaks the line where the app was closed", () => {
    const minute = 60_000;
    const runs = segments({ points: [{ at: 0 }, { at: minute }, { at: 20 * minute }] });
    expect(runs.map((run) => run.length)).toEqual([2, 1]);
  });
});
