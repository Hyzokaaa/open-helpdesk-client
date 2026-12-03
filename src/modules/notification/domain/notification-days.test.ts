import { describe, expect, it } from "vitest";
import { dayHeading, dayKeyOf, groupByDay, timeOf } from "./notification-days";

const t = (key: string) => ({ "notifications.today": "Today", "notifications.yesterday": "Yesterday" }[key] ?? key);

describe("notification days", () => {
  it("takes the day and the time in the user's time zone", () => {
    // 23:30 in London is already the next day in Madrid
    expect(dayKeyOf("2026-12-01T23:30:00Z", "Europe/London")).toBe("2026-12-01");
    expect(dayKeyOf("2026-12-01T23:30:00Z", "Europe/Madrid")).toBe("2026-12-02");
    expect(timeOf("2026-12-01T23:30:00Z", "Europe/Madrid")).toBe("00:30");
  });

  it("gathers the notifications under their day, keeping their order", () => {
    const items = [
      { id: "a", at: "2026-12-02T20:01:00Z" },
      { id: "b", at: "2026-12-02T12:05:00Z" },
      { id: "c", at: "2026-12-01T20:27:00Z" },
    ];
    expect(groupByDay(items, (i) => i.at, "UTC").map((g) => [g.day, g.items.map((i) => i.id)])).toEqual([
      ["2026-12-02", ["a", "b"]],
      ["2026-12-01", ["c"]],
    ]);
  });

  it("names today and yesterday, and dates any other day in the user's order", () => {
    const options = { now: new Date("2026-12-02T10:00:00Z"), timezone: "UTC", format: "DD/MM/YYYY" as const, t };
    expect(dayHeading("2026-12-02", options)).toBe("Today");
    expect(dayHeading("2026-12-01", options)).toBe("Yesterday");
    expect(dayHeading("2026-11-25", options)).toBe("25/11/2026");
    expect(dayHeading("2026-11-25", { ...options, format: "MM/DD/YYYY" })).toBe("11/25/2026");
  });

  it("knows yesterday across a month end, in the user's zone", () => {
    const options = { now: new Date("2026-12-01T00:30:00Z"), timezone: "America/Havana", format: "DD/MM/YYYY" as const, t };
    // Still 30 November in Havana: yesterday is the 29th
    expect(dayHeading("2026-11-30", options)).toBe("Today");
    expect(dayHeading("2026-11-29", options)).toBe("Yesterday");
  });
});
