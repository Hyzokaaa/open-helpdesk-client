import { describe, expect, it } from "vitest";
import { slugProblem, slugSaveErrorKey } from "./workspace-slug";

describe("A workspace address typed in its settings", () => {
  it("takes lowercase letters, digits and single hyphens, 3 to 50 of them", () => {
    expect(slugProblem("customer-support")).toBeNull();
    expect(slugProblem("it2")).toBeNull();
    expect(slugProblem("")).toBe("workspaceSettings.slugRequired");
    expect(slugProblem("ab")).toBe("workspaceSettings.slugLength");
    expect(slugProblem("a".repeat(51))).toBe("workspaceSettings.slugLength");
    expect(slugProblem("two--hyphens")).toBe("workspaceSettings.slugShape");
    expect(slugProblem("-edge")).toBe("workspaceSettings.slugShape");
    expect(slugProblem("Upper")).toBe("workspaceSettings.slugShape");
    expect(slugProblem("ñandú")).toBe("workspaceSettings.slugShape");
  });

  it("refuses the words the app's own pages use", () => {
    expect(slugProblem("deleted")).toBe("workspaceSettings.slugReserved");
    expect(slugProblem("resolve-slug")).toBe("workspaceSettings.slugReserved");
    // A portal at /portal/kb or /portal/tickets would never be reached
    expect(slugProblem("kb")).toBe("workspaceSettings.slugLength");
    expect(slugProblem("tickets")).toBe("workspaceSettings.slugReserved");
    // Words that collide with no route stay free
    expect(slugProblem("portal-link")).toBeNull();
    expect(slugProblem("admin")).toBeNull();
  });

  it("says why the server refused it, in the reader's language", () => {
    expect(slugSaveErrorKey("This address is already taken")).toBe("workspaceSettings.slugTaken");
    expect(slugSaveErrorKey("The address changed recently: it can change again from 2027-01-06")).toBe("workspaceSettings.slugTooSoon");
    expect(slugSaveErrorKey("This address is reserved")).toBe("workspaceSettings.slugReserved");
    expect(slugSaveErrorKey("Something else")).toBe("workspaceSettings.updateError");
    expect(slugSaveErrorKey(undefined)).toBe("workspaceSettings.updateError");
  });
});
