import { describe, expect, it } from "vitest";
import { matchingTeams } from "./TeamMultiSelect";

describe("Teams found as one types", () => {
  const teams = Array.from({ length: 30 }, (_, i) => ({ id: `t${i}`, name: `Team ${String(i).padStart(2, "0")}` }));

  it("lists the first ones by name before anything is typed, and the rest by their name", () => {
    expect(matchingTeams(teams, "")).toHaveLength(20);
    expect(matchingTeams(teams, "")[0].name).toBe("Team 00");
    expect(matchingTeams(teams, "team 2").map((t) => t.name)).toEqual(["Team 20", "Team 21", "Team 22", "Team 23", "Team 24", "Team 25", "Team 26", "Team 27", "Team 28", "Team 29"]);
  });

  it("finds them in any case and finds nothing that does not match", () => {
    expect(matchingTeams([{ id: "a", name: "Night shift" }], "NIGHT")).toHaveLength(1);
    expect(matchingTeams([{ id: "a", name: "Night shift" }], "day")).toEqual([]);
  });
});
