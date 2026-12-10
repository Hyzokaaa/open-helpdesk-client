import { describe, expect, it } from "vitest";
import { formatDay } from "./format-date";

describe("formatDay", () => {
  it("gives the day in the user's order and time zone, without the time", () => {
    const moment = "2026-11-30T23:30:00.000Z";
    expect(formatDay(moment, "DD/MM/YYYY", "UTC")).toBe("30/11/2026");
    expect(formatDay(moment, "YYYY-MM-DD", "Europe/Madrid")).toBe("2026-12-01");
    expect(formatDay(moment, "MM/DD/YYYY", "America/New_York")).toBe("11/30/2026");
  });
});
