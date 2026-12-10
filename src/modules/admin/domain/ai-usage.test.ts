import { describe, expect, it } from "vitest";
import { formatUsdCost, monthLabel, parseMonthParam, recentMonths, usageMonth } from "./ai-usage";

const now = new Date("2026-12-05T10:00:00Z");

describe("months", () => {
  it("counts in UTC, like the server", () => {
    expect(usageMonth(new Date("2026-12-01T02:00:00Z"))).toBe("2026-12");
    expect(usageMonth(new Date("2026-11-30T23:00:00Z"))).toBe("2026-11");
  });

  it("offers this month and the ones before, across the year", () => {
    expect(recentMonths(now, 13)).toEqual([
      "2026-12", "2026-11", "2026-10", "2026-09", "2026-08", "2026-07", "2026-06",
      "2026-05", "2026-04", "2026-03", "2026-02", "2026-01", "2025-12",
    ]);
  });

  it("takes a month from the address, or this month", () => {
    expect(parseMonthParam("2026-07", now)).toBe("2026-07");
    expect(parseMonthParam("2026-13", now)).toBe("2026-12");
    expect(parseMonthParam(null, now)).toBe("2026-12");
  });

  it("names the month in the reader's language", () => {
    expect(monthLabel("2026-12", "en")).toBe("December 2026");
  });
});

describe("formatUsdCost", () => {
  it("shows cents from a cent up", () => {
    expect(formatUsdCost("1234.5")).toBe("$1,234.50");
    expect(formatUsdCost("0.010000000000")).toBe("$0.01");
  });

  it("keeps fractions of a cent visible", () => {
    expect(formatUsdCost("0.000270000000")).toBe("$0.00027");
    expect(formatUsdCost("0.004321000000")).toBe("$0.0043");
  });

  it("shows nothing spent as zero", () => {
    expect(formatUsdCost("0")).toBe("$0.00");
  });
});
