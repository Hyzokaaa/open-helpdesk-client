import { describe, expect, it } from "vitest";
import { formatCsat, formatHours } from "./stat-format";

describe("Statistics figures", () => {
  it("read durations in minutes, hours or days, and N/A for none", () => {
    expect(formatHours(null)).toBe("N/A");
    expect(formatHours(0.5)).toBe("30m");
    expect(formatHours(0.004)).toBe("<1m");
    expect(formatHours(0)).toBe("<1m");
    expect(formatHours(5)).toBe("5.0h");
    expect(formatHours(48)).toBe("2.0d");
  });

  it("read satisfaction as a percentage", () => {
    expect(formatCsat(null)).toBe("N/A");
    expect(formatCsat(66.6)).toBe("67%");
  });
});
