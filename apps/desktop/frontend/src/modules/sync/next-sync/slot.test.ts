import { describe, expect, it } from "vite-plus/test";
import { formatCountdown, slotPosition } from "./slot";

const slotMs = 15 * 60_000;
const jitterMs = 30_000;

describe("slotPosition", () => {
  it("finds the next quarter hour in UTC", () => {
    const now = Date.UTC(2026, 11, 12, 14, 31, 10);
    const position = slotPosition({ now, slotMs, jitterMs });
    expect(position.nextAt).toBe(Date.UTC(2026, 11, 12, 14, 45));
    expect(position.remainingMs).toBe(13 * 60_000 + 50_000);
    expect(position.startingSoon).toBe(false);
  });

  it("moves to the following slot exactly on a slot, and flags the jitter window", () => {
    const now = Date.UTC(2026, 11, 12, 14, 45, 0);
    const onSlot = slotPosition({ now, slotMs, jitterMs });
    expect(onSlot.nextAt).toBe(Date.UTC(2026, 11, 12, 15, 0));
    expect(onSlot.startingSoon).toBe(true);
    expect(slotPosition({ now: now + jitterMs, slotMs, jitterMs }).startingSoon).toBe(false);
  });
});

describe("formatCountdown", () => {
  it("formats minutes and seconds, rounding up", () => {
    expect(formatCountdown({ ms: 13 * 60_000 + 49_100 })).toBe("13:50");
    expect(formatCountdown({ ms: 900 })).toBe("0:01");
    expect(formatCountdown({ ms: -5 })).toBe("0:00");
  });

  it("adds hours when needed", () => {
    expect(formatCountdown({ ms: 3_723_000 })).toBe("1:02:03");
  });
});
