import { describe, expect, it } from "vitest";
import { menuPosition } from "./menu-position";

const button = (top: number) => ({ top, bottom: top + 32, right: 500 });

describe("menuPosition", () => {
  it("opens below the button when the menu fits there", () => {
    expect(menuPosition(button(100), 120, 800)).toEqual({ top: 136, right: 500, maxHeight: 656 });
  });

  it("opens above the button on the last row of a table", () => {
    expect(menuPosition(button(740), 120, 800)).toEqual({ bottom: 64, right: 500, maxHeight: 728 });
  });

  it("stays below, scrolling, when there is even less room above", () => {
    expect(menuPosition(button(60), 400, 300)).toEqual({ top: 96, right: 500, maxHeight: 196 });
  });

  it("opens above, scrolling, when that side has more room but not enough", () => {
    expect(menuPosition(button(200), 400, 300)).toEqual({ bottom: 104, right: 500, maxHeight: 188 });
  });
});
