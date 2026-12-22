import { describe, expect, it } from "vitest";
import { assignErrorKey, releaseOutcome, teamsLabel } from "./ticket-assignees";

describe("A refused assignment", () => {
  it("says an empty team cannot take it, and anything else as the caller says", () => {
    expect(assignErrorKey({ status: 400, code: "team-has-no-agents" }, "tickets.assignError")).toBe("tickets.teamHasNoAgents");
    expect(assignErrorKey({ status: 400 }, "tickets.assignError")).toBe("tickets.assignError");
    expect(assignErrorKey(undefined, "ticketDetail.actionError")).toBe("ticketDetail.actionError");
  });
});

describe("Letting go of a ticket", () => {
  const me = { type: "agent" as const, id: "me", firstName: "Me", lastName: "Self" };
  const ana = { type: "agent" as const, id: "ana", firstName: "Ana", lastName: "Test" };
  const l2 = { type: "team" as const, id: "l2", name: "Level 2" };

  it("leaves nobody when the viewer was the only one: back to the queue", () => {
    expect(releaseOutcome([me], "me")).toEqual({ stays: [], throughTeams: [] });
  });

  it("names who stays, and the teams of the viewer's through which they still have it", () => {
    expect(releaseOutcome([me, ana, l2], "me", ["l2"])).toEqual({ stays: ["Ana Test", "Level 2"], throughTeams: ["Level 2"] });
    expect(releaseOutcome([me, ana, l2], "me", [])).toEqual({ stays: ["Ana Test", "Level 2"], throughTeams: [] });
  });
});

describe("The teams beside a ticket's avatars", () => {
  it("names the first team and counts the rest; nothing without teams", () => {
    const ana = { type: "agent" as const, id: "ana", firstName: "Ana", lastName: "Test" };
    expect(teamsLabel([ana, { type: "team", id: "l1", name: "Level 1" }, { type: "team", id: "l2", name: "Level 2" }])).toEqual({ first: "Level 1", more: 1 });
    expect(teamsLabel([{ type: "team", id: "l1", name: "Level 1" }])).toEqual({ first: "Level 1", more: 0 });
    expect(teamsLabel([ana])).toBeNull();
    expect(teamsLabel(undefined)).toBeNull();
  });
});
