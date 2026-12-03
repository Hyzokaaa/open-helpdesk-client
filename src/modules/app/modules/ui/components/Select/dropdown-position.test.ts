import { describe, expect, it } from "vitest";
import { DROPDOWN_MAX_HEIGHT, dropdownPosition } from "./dropdown-position";

const button = (top: number) => ({ top, bottom: top + 36, left: 10, width: 300 });

describe("dropdownPosition", () => {
  it("opens below the button when the list fits there", () => {
    expect(dropdownPosition(button(100), 1000)).toEqual({ top: 140, left: 10, width: 300, maxHeight: DROPDOWN_MAX_HEIGHT });
  });

  it("opens above the button near the bottom of the window", () => {
    expect(dropdownPosition(button(900), 1000)).toEqual({ bottom: 104, left: 10, width: 300, maxHeight: DROPDOWN_MAX_HEIGHT });
  });

  it("stays below, shorter, when there is less room above than below", () => {
    expect(dropdownPosition(button(100), 400)).toEqual({ top: 140, left: 10, width: 300, maxHeight: 252 });
  });

  it("opens above, shorter, when that side has more room but not a full list", () => {
    expect(dropdownPosition(button(200), 300)).toEqual({ bottom: 104, left: 10, width: 300, maxHeight: 188 });
  });
});
