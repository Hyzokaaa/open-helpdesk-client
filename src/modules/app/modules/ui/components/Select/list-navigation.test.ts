import { describe, expect, it } from "vitest";
import { isListNavigationKey, isTypeaheadKey, moveActive, typeaheadMatch } from "./list-navigation";

describe("moveActive", () => {
  it("starts at the first item going down and at the last going up", () => {
    expect(moveActive("ArrowDown", -1, 4)).toBe(0);
    expect(moveActive("ArrowUp", -1, 4)).toBe(3);
  });

  it("moves one step and stops at the ends of a listbox", () => {
    expect(moveActive("ArrowDown", 1, 4)).toBe(2);
    expect(moveActive("ArrowDown", 3, 4)).toBe(3);
    expect(moveActive("ArrowUp", 0, 4)).toBe(0);
  });

  it("goes round in a menu", () => {
    expect(moveActive("ArrowDown", 3, 4, { wrap: true })).toBe(0);
    expect(moveActive("ArrowUp", 0, 4, { wrap: true })).toBe(3);
  });

  it("jumps to the first and last items with Home and End", () => {
    expect(moveActive("Home", 2, 4)).toBe(0);
    expect(moveActive("End", 0, 4)).toBe(3);
  });

  it("skips items that cannot take the highlight", () => {
    const isEnabled = (i: number) => i !== 1 && i !== 3;
    expect(moveActive("ArrowDown", 0, 4, { isEnabled })).toBe(2);
    expect(moveActive("End", 0, 4, { isEnabled })).toBe(2);
    expect(moveActive("ArrowDown", 2, 4, { isEnabled, wrap: true })).toBe(0);
  });

  it("has nothing to highlight in an empty list", () => {
    expect(moveActive("ArrowDown", -1, 0)).toBe(-1);
    expect(moveActive("Home", -1, 0)).toBe(-1);
  });
});

describe("typeaheadMatch", () => {
  const labels = ["Apple", "Banana", "Blueberry", "Cherry"];

  it("finds the next item starting with the letter typed", () => {
    expect(typeaheadMatch(labels, "b", -1)).toBe(1);
    expect(typeaheadMatch(labels, "C", 0)).toBe(3);
  });

  it("cycles through the items starting with the same letter", () => {
    expect(typeaheadMatch(labels, "b", 1)).toBe(2);
    expect(typeaheadMatch(labels, "b", 2)).toBe(1);
    expect(typeaheadMatch(labels, "bb", 1)).toBe(2);
  });

  it("keeps the current item while a longer query still matches it", () => {
    expect(typeaheadMatch(labels, "bl", 2)).toBe(2);
    expect(typeaheadMatch(labels, "ba", 2)).toBe(1);
  });

  it("finds nothing when no item matches", () => {
    expect(typeaheadMatch(labels, "z", 0)).toBe(-1);
    expect(typeaheadMatch(labels, "", 0)).toBe(-1);
  });
});

describe("keys", () => {
  it("tells the navigation keys apart", () => {
    expect(isListNavigationKey("Home")).toBe(true);
    expect(isListNavigationKey("Enter")).toBe(false);
  });

  it("takes plain printable characters for typeahead, not shortcuts or space", () => {
    const key = (k: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) =>
      ({ key: k, ctrlKey: false, metaKey: false, altKey: false, ...mods });
    expect(isTypeaheadKey(key("a"))).toBe(true);
    expect(isTypeaheadKey(key(" "))).toBe(false);
    expect(isTypeaheadKey(key("a", { ctrlKey: true }))).toBe(false);
    expect(isTypeaheadKey(key("ArrowDown"))).toBe(false);
  });
});
