import { describe, expect, it } from "vitest";
import { getDateRange, getPreviousDateRange } from "./get-date-range";

describe("getDateRange", () => {
  const now = new Date(2026, 9, 3, 15, 30); // local time

  it("returns no bounds for all time", () => {
    expect(getDateRange("all", now)).toEqual({ dateFrom: "", dateTo: "" });
  });

  it("sends local start and end of day as real instants, not local time labelled Z", () => {
    const { dateFrom, dateTo } = getDateRange("7d", now);
    expect(new Date(dateFrom).getTime()).toBe(new Date(2026, 8, 26, 0, 0, 0, 0).getTime());
    expect(new Date(dateTo).getTime()).toBe(new Date(2026, 9, 3, 23, 59, 59, 999).getTime());
    expect(dateFrom.endsWith("Z")).toBe(true);
  });

  it("defaults unknown presets to 30 days", () => {
    const { dateFrom } = getDateRange("bogus", now);
    expect(new Date(dateFrom).getTime()).toBe(new Date(2026, 8, 3, 0, 0, 0, 0).getTime());
  });

  it("gives the period before as long as the preset's and ending the day before it starts", () => {
    const previous = getPreviousDateRange("7d", now)!;
    expect(new Date(previous.dateFrom).getTime()).toBe(new Date(2026, 8, 18, 0, 0, 0, 0).getTime());
    expect(new Date(previous.dateTo).getTime()).toBe(new Date(2026, 8, 25, 23, 59, 59, 999).getTime());
  });

  it("has no period before all time", () => {
    expect(getPreviousDateRange("all", now)).toBeNull();
  });
});
