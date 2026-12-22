import { describe, expect, it } from "vitest";
import { teamHasAgents } from "./team-agents";

describe("A team that can take tickets", () => {
  it("has somebody of the staff in it", () => {
    expect(teamHasAgents({ agentCount: 2 })).toBe(true);
    expect(teamHasAgents({ agentCount: 0 })).toBe(false);
  });

  it("is taken as able when the server does not say: it still refuses an empty one", () => {
    expect(teamHasAgents({})).toBe(true);
  });
});
