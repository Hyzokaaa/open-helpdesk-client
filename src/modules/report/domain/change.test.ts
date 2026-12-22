import { describe, expect, it } from "vitest";
import { changeOf, changeText, isGoodNews, pointsChange } from "./change";

describe("changeOf", () => {
  it("says which way and by how much of the earlier figure", () => {
    expect(changeOf(25, 20)).toEqual({ direction: "up", ratio: 0.25 });
    expect(changeOf(15, 20)).toEqual({ direction: "down", ratio: 0.25 });
    expect(changeOf(20, 20)).toEqual({ direction: "same", ratio: 0 });
  });

  it("gives no share when the earlier figure was zero", () => {
    expect(changeOf(4, 0)).toEqual({ direction: "up", ratio: null });
  });

  it("gives nothing when a figure is unknown", () => {
    expect(changeOf(null, 3)).toBeNull();
    expect(changeOf(3, undefined)).toBeNull();
  });
});

describe("isGoodNews", () => {
  it("depends on whether more is better for that figure", () => {
    expect(isGoodNews({ direction: "up", ratio: 0.1 }, true)).toBe(true);
    expect(isGoodNews({ direction: "up", ratio: 0.1 }, false)).toBe(false);
    expect(isGoodNews({ direction: "down", ratio: 0.1 }, false)).toBe(true);
    expect(isGoodNews({ direction: "same", ratio: 0 }, true)).toBeNull();
  });
});

describe("changeText", () => {
  it("keeps one decimal under ten per cent", () => {
    expect(changeText({ direction: "up", ratio: 0.083 })).toBe("8.3%");
    expect(changeText({ direction: "up", ratio: 0.05 })).toBe("5%");
    expect(changeText({ direction: "down", ratio: 0.254 })).toBe("25%");
    expect(changeText({ direction: "up", ratio: null })).toBe("");
  });
});

describe("pointsChange", () => {
  it("counts the points between two percentages", () => {
    expect(pointsChange(91, 77)).toEqual({ direction: "up", ratio: 14 / 77, points: 14 });
    expect(pointsChange(80, 82.5)?.points).toBe(2.5);
    expect(pointsChange(91, 76.7)?.points).toBe(14);
    expect(pointsChange(null, 77)).toBeNull();
  });
});
