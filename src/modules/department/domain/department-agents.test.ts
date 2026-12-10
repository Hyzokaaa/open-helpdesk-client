import { describe, expect, it } from "vitest";
import { agentsChanged, canBeDepartmentAgent } from "./department-agents";

describe("department agents", () => {
  it("only the team can be in a department", () => {
    expect(["admin", "supervisor", "agent"].every(canBeDepartmentAgent)).toBe(true);
    expect(canBeDepartmentAgent("user")).toBe(false);
  });


  it("a change of order is not a change of agents", () => {
    expect(agentsChanged(["a", "b"], ["b", "a"])).toBe(false);
    expect(agentsChanged(["a"], ["a", "b"])).toBe(true);
    expect(agentsChanged(["a", "b"], ["a", "c"])).toBe(true);
  });
});
