import { describe, expect, it } from "vitest";
import {
  EMPTY_SELECTION, FILTER_MINE, FILTER_NONE, TicketListSelection, isDefaultStatuses, parseSelection, pruneSelection,
  selectionFilterCount, shownStatusIds, statusParams, toggleAllStatuses, toggleStatus,
} from "./ticket-list-selection";

// The workspace's statuses as the filter lists them: the seeded ones, and "Deploy" of in-progress
const STATUSES = [
  { id: "open", behaviour: "open" },
  { id: "pending", behaviour: "pending" },
  { id: "progress", behaviour: "in-progress" },
  { id: "deploy", behaviour: "in-progress" },
  { id: "resolved", behaviour: "resolved" },
  { id: "discarded", behaviour: "discarded" },
];
const ALL = STATUSES.map((s) => s.id);
const withStatuses = (statusIds: string[] | null): TicketListSelection => ({ ...EMPTY_SELECTION, statusIds });

describe("ticket list selection", () => {
  it("shows the active statuses to the team and every status to requesters by default", () => {
    expect(shownStatusIds(EMPTY_SELECTION, STATUSES, false)).toEqual(["open", "pending", "progress", "deploy"]);
    expect(shownStatusIds(EMPTY_SELECTION, STATUSES, true)).toEqual(ALL);
  });

  it("asks for the default by behaviour, so statuses added later are in it", () => {
    expect(statusParams(EMPTY_SELECTION, STATUSES, false)).toEqual({ statuses: ["open", "pending", "in-progress", "waiting"] });
    expect(statusParams(EMPTY_SELECTION, STATUSES, true)).toEqual({});
    // Before the statuses load too
    expect(statusParams(EMPTY_SELECTION, [], false)).toEqual({ statuses: ["open", "pending", "in-progress", "waiting"] });
  });

  it("asks for a choice by status", () => {
    const deployOnly = withStatuses(["deploy"]);
    expect(statusParams(deployOnly, STATUSES, false)).toEqual({ statusIds: ["deploy"] });
    // Before the statuses load, as it was saved
    expect(statusParams(deployOnly, [], false)).toEqual({ statusIds: ["deploy"] });
  });

  it("ticks and unticks statuses, and the default is not a filter", () => {
    const withResolved = withStatuses(toggleStatus(EMPTY_SELECTION, "resolved", STATUSES, false));
    expect(shownStatusIds(withResolved, STATUSES, false)).toEqual(["open", "pending", "progress", "deploy", "resolved"]);
    expect(selectionFilterCount(withResolved, false)).toBe(1);
    // Unticking it again is the default once more
    expect(toggleStatus(withResolved, "resolved", STATUSES, false)).toBeNull();
    expect(selectionFilterCount(EMPTY_SELECTION, false)).toBe(0);
  });

  it("tells apart two statuses of one behaviour", () => {
    const withoutDeploy = withStatuses(toggleStatus(EMPTY_SELECTION, "deploy", STATUSES, false));
    expect(shownStatusIds(withoutDeploy, STATUSES, false)).toEqual(["open", "pending", "progress"]);
    expect(statusParams(withoutDeploy, STATUSES, false)).toEqual({ statusIds: ["open", "pending", "progress"] });
  });

  it("the last status ticked cannot be unticked", () => {
    const onlyOpen = withStatuses(["open"]);
    expect(toggleStatus(onlyOpen, "open", STATUSES, false)).toEqual(["open"]);
    expect(toggleStatus(onlyOpen, "resolved", STATUSES, false)).toEqual(["open", "resolved"]);
  });

  it("All ticks every status, and again goes back to the default", () => {
    const all = withStatuses(toggleAllStatuses(EMPTY_SELECTION, STATUSES, false));
    expect(shownStatusIds(all, STATUSES, false)).toEqual(ALL);
    expect(statusParams(all, STATUSES, false)).toEqual({});
    expect(toggleAllStatuses(all, STATUSES, false)).toBeNull();
    expect(isDefaultStatuses(withStatuses(toggleAllStatuses(all, STATUSES, false)))).toBe(true);
  });

  it("counts a filter once however many values it has", () => {
    expect(selectionFilterCount({ ...EMPTY_SELECTION, priorities: ["high", "critical"], tagIds: ["a", "b", "c"] }, false)).toBe(2);
  });

  it("reads back only what can still be a value", () => {
    const raw = JSON.stringify({ statusIds: ["deploy", 3], priorities: ["high", "urgent"], departmentIds: ["d1", FILTER_NONE, 7], tagIds: [FILTER_NONE, "t1"] });
    expect(parseSelection(raw)).toEqual({ ...EMPTY_SELECTION, statusIds: ["deploy"], priorities: ["high"], departmentIds: ["d1", FILTER_NONE], tagIds: ["t1"] });
    expect(parseSelection(JSON.stringify({ reopened: true })).reopened).toBe(true);
    expect(parseSelection(JSON.stringify({ reopened: "yes" })).reopened).toBe(false);
  });

  it("a selection saved by behaviour, before the workspace statuses, goes back to the default", () => {
    expect(parseSelection(JSON.stringify({ statuses: ["resolved"] })).statusIds).toBeNull();
  });

  it("falls back to the default for anything broken", () => {
    for (const raw of [null, "", "{", "[]", "null", "5", JSON.stringify({ statuses: ["closed"] })]) {
      expect(parseSelection(raw)).toEqual(EMPTY_SELECTION);
    }
  });

  it("drops the ids that no longer exist, keeping 'none'", () => {
    const selection = { ...EMPTY_SELECTION, departmentIds: ["gone", FILTER_NONE, FILTER_MINE, "d1"], tagIds: ["t1", "gone"] };
    expect(pruneSelection(selection, { departmentIds: ["d1"], tagIds: ["t1"] }))
      .toEqual({ ...selection, departmentIds: [FILTER_NONE, FILTER_MINE, "d1"], tagIds: ["t1"] });
    // Nothing to drop: the same object, so nothing reloads
    const clean = { ...EMPTY_SELECTION, departmentIds: ["d1"] };
    expect(pruneSelection(clean, { departmentIds: ["d1"] })).toBe(clean);
    // A list not loaded is not checked
    expect(pruneSelection(selection, {})).toBe(selection);
  });

  it("drops the statuses deleted since, and with none left goes back to the default", () => {
    expect(pruneSelection(withStatuses(["deploy", "gone"]), { statusIds: ALL }).statusIds).toEqual(["deploy"]);
    expect(pruneSelection(withStatuses(["gone"]), { statusIds: ALL }).statusIds).toBeNull();
  });
});

describe("who has the tickets of the list", () => {
  it("remembers \"to me\" and \"unassigned\", nothing else, and counts as one filter", () => {
    const selection = parseSelection(JSON.stringify({ assigned: ["mine", "none", "others"] }));
    expect(selection.assigned).toEqual(["mine", "none"]);
    expect(selectionFilterCount(selection, false)).toBe(1);
  });

  it("keeps \"my teams\" while the teams it had are pruned", () => {
    const selection = { ...EMPTY_SELECTION, teamIds: ["mine", "gone", "l1"] };
    expect(pruneSelection(selection, { teamIds: ["l1"] }).teamIds).toEqual(["mine", "l1"]);
  });
});
