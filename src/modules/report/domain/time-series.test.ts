import { describe, expect, it } from "vitest";
import { byWeek, chartSeries, fillDays, inBuckets } from "./time-series";

const day = (d: string) => new Date(`${d}T12:00:00`);

describe("fillDays", () => {
  it("gives every day of the range a point, zero where there were no tickets", () => {
    const filled = fillDays([{ date: "2026-12-02", created: 3, resolved: 1 }], ["created", "resolved"], day("2026-12-01"), day("2026-12-04"));
    expect(filled).toEqual([
      { date: "2026-12-01", created: 0, resolved: 0 },
      { date: "2026-12-02", created: 3, resolved: 1 },
      { date: "2026-12-03", created: 0, resolved: 0 },
      { date: "2026-12-04", created: 0, resolved: 0 },
    ]);
  });

  it("reads a date that comes with a time", () => {
    expect(fillDays([{ date: "2026-12-01T00:00:00.000Z", resolved: 2 }], ["resolved"], day("2026-12-01"), day("2026-12-01"))).toEqual([{ date: "2026-12-01", resolved: 2 }]);
  });
});

describe("byWeek", () => {
  it("adds the days of a week under its Monday", () => {
    const days = fillDays([{ date: "2026-12-01", created: 2 }, { date: "2026-12-06", created: 1 }, { date: "2026-12-07", created: 5 }], ["created"], day("2026-12-01"), day("2026-12-08"));
    expect(byWeek(days, ["created"])).toEqual([{ date: "2026-11-30", created: 3 }, { date: "2026-12-07", created: 5 }]);
  });
});

describe("chartSeries", () => {
  it("counts by day in a short period and by week in a long one", () => {
    expect(chartSeries([], ["created"], day("2026-12-01"), day("2026-12-30")).unit).toBe("day");
    expect(chartSeries([], ["created"], day("2026-09-01"), day("2026-12-30")).unit).toBe("week");
  });

  it("starts on the first day with tickets when the period has no start", () => {
    const series = chartSeries([{ date: "2026-12-10", created: 1 }, { date: "2026-12-08", created: 4 }], ["created"], null, day("2026-12-11"));
    expect(series.points.map((p) => p.date)).toEqual(["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"]);
  });

  it("draws nothing when there is nothing and no start", () => {
    expect(chartSeries([], ["created"], null, day("2026-12-11")).points).toEqual([]);
  });

  it("keeps a day the server dated just outside the period, so the chart adds up to the figures", () => {
    const series = chartSeries([{ date: "2026-12-12", created: 2 }, { date: "2026-12-09", created: 1 }], ["created"], day("2026-12-10"), day("2026-12-11"));
    expect(series.points.map((p) => p.date)).toEqual(["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"]);
    expect(series.points.reduce((sum, p) => sum + p.created, 0)).toBe(3);
  });
});

describe("inBuckets", () => {
  it("adds a long run up into a few points and leaves a short one alone", () => {
    expect(inBuckets([1, 2, 3], 12)).toEqual([1, 2, 3]);
    expect(inBuckets([1, 1, 1, 1, 1, 1, 1], 3)).toEqual([3, 3, 1]);
  });
});
