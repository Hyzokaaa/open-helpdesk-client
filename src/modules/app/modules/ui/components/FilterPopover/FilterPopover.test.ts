import { describe, expect, it } from "vitest";
import { buildInitialState, getActiveFilterCount, getFilterChips, removeFilterChip, selectedValues, type FilterSection, type FilterState } from "./FilterPopover";

const sections: FilterSection[] = [
  { key: "actions", label: "Action", type: "multi", options: [{ value: "a1", label: "Created" }, { value: "a2", label: "Deleted" }] },
  { key: "level", label: "Level", type: "single", options: [{ value: "info", label: "Info" }] },
  { key: "userIds", label: "User", type: "lookup", options: [], search: async () => [] },
];
const ana = { value: "ana", label: "Ana" };
const gone = { value: "gone", label: "Gone (former member)" };

describe("Filters with a section searched on the server", () => {
  it("starts empty and counts a section once it has a choice", () => {
    const state = buildInitialState(sections);
    expect(state.userIds).toEqual({ type: "lookup", selected: [] });
    expect(getActiveFilterCount(state)).toBe(0);
    expect(getActiveFilterCount({ ...state, userIds: { type: "lookup", selected: [ana] } })).toBe(1);
  });

  it("shows each chosen person by the name kept with the choice", () => {
    const state: FilterState = { ...buildInitialState(sections), userIds: { type: "lookup", selected: [ana, gone] } };
    expect(getFilterChips(sections, state).map((c) => c.label)).toEqual(["Ana", "Gone (former member)"]);
    expect(selectedValues(state, "userIds")).toEqual(["ana", "gone"]);
  });

  it("sums up more than three in one chip, which clears them all", () => {
    const many = ["a", "b", "c", "d"].map((v) => ({ value: v, label: v }));
    const state: FilterState = { ...buildInitialState(sections), userIds: { type: "lookup", selected: many } };
    const [chip] = getFilterChips(sections, state);
    expect(chip).toMatchObject({ summary: true, label: "User: 4" });
    expect(selectedValues(removeFilterChip(state, chip), "userIds")).toBeUndefined();
  });

  it("removes one chip of any kind without touching the others", () => {
    const state: FilterState = {
      actions: { type: "multi", selected: ["a1", "a2"] },
      level: { type: "single", value: "info" },
      userIds: { type: "lookup", selected: [ana, gone] },
    };
    const chips = getFilterChips(sections, state);
    const without = (label: string) => removeFilterChip(state, chips.find((c) => c.label === label)!);
    expect(without("Ana").userIds).toEqual({ type: "lookup", selected: [gone] });
    expect(without("Created").actions).toEqual({ type: "multi", selected: ["a2"] });
    expect(without("Info").level).toEqual({ type: "single", value: undefined });
    expect(without("Ana").actions).toBe(state.actions);
  });

  it("sends no filter for a section with nothing chosen", () => {
    expect(selectedValues(buildInitialState(sections), "actions")).toBeUndefined();
    expect(selectedValues(buildInitialState(sections), "level")).toBeUndefined();
  });
});
