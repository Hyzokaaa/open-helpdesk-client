import { describe, expect, it } from "vitest";
import { assignmentAfterStatus } from "./ticket-assignment-rule";

describe("what a status change does to the assignee", () => {
  it("the queue lets go of whoever had it", () => {
    expect(assignmentAfterStatus("open", true)).toBe("lets-go");
    expect(assignmentAfterStatus("open", false)).toBeNull();
  });

  it("work with nobody assigned is taken by whoever moves it", () => {
    expect(assignmentAfterStatus("pending", false)).toBe("takes");
    expect(assignmentAfterStatus("in-progress", false)).toBe("takes");
    expect(assignmentAfterStatus("in-progress", true)).toBeNull();
  });

  it("closing keeps whoever had it", () => {
    expect(assignmentAfterStatus("resolved", false)).toBeNull();
    expect(assignmentAfterStatus("discarded", true)).toBeNull();
  });
});
