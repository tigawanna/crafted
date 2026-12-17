import { describe, expect, it } from "vite-plus/test";
import type { MinuteStats, Sample } from "./telemetry-client";
import { appendSample, cpuHistogram, formatBytes, RECENT_LIMIT, typicalCpu } from "./samples";

function minute({ cpuMedian }: { cpuMedian: number }): MinuteStats {
  return {
    minute: 0,
    samples: 30,
    cpuMedian,
    cpuP95: cpuMedian,
    cpuMax: cpuMedian,
    rssMedian: 0,
    rssMax: 0,
  };
}

function sample({ at }: { at: number }): Sample {
  return {
    at,
    cpuPercent: 1,
    appCpuPercent: 1,
    webviewCpuPercent: 0,
    rssBytes: 0,
    goHeapBytes: 0,
    processes: 1,
    activities: [],
  };
}

describe("telemetry samples", () => {
  it("keeps only the newest samples", () => {
    let samples: Sample[] = [];
    for (let at = 0; at < RECENT_LIMIT + 5; at++)
      samples = appendSample({ samples, sample: sample({ at }) });
    expect(samples).toHaveLength(RECENT_LIMIT);
    expect(samples[0]?.at).toBe(5);
  });

  it("bins minutes by median CPU", () => {
    const bins = cpuHistogram({
      minutes: [minute({ cpuMedian: 1 }), minute({ cpuMedian: 1.5 }), minute({ cpuMedian: 45 })],
    });
    expect(bins.find((b) => b.from === 0)?.minutes).toBe(2);
    expect(bins.find((b) => b.from === 40)?.minutes).toBe(1);
    expect(bins.reduce((sum, b) => sum + b.minutes, 0)).toBe(3);
  });

  it("puts 100% in the last bin", () => {
    const bins = cpuHistogram({ minutes: [minute({ cpuMedian: 100 })] });
    expect(bins[bins.length - 1]?.minutes).toBe(1);
  });

  it("reports the typical CPU and formats bytes", () => {
    expect(
      typicalCpu({
        minutes: [minute({ cpuMedian: 1 }), minute({ cpuMedian: 9 }), minute({ cpuMedian: 3 })],
      }),
    ).toBe(3);
    expect(formatBytes({ bytes: 512 * 1024 * 1024 })).toBe("512 MB");
    expect(formatBytes({ bytes: 1.5 * 1024 * 1024 * 1024 })).toBe("1.5 GB");
  });
});
