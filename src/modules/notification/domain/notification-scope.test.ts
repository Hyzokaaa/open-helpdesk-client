import { describe, expect, it } from "vitest";
import { notificationScopeOf, scopeParams } from "./notification-scope";

describe("notification scope", () => {
  it("shows every workspace on the central domain", () => {
    expect(notificationScopeOf(null)).toBeNull();
    expect(scopeParams(null)).toEqual({});
  });

  it("shows only the custom domain's workspaces, by slug", () => {
    const scope = notificationScopeOf([{ slug: "acme" }, { slug: "acme" }, { slug: "beta" }]);
    expect(scope).toEqual(["acme", "beta"]);
    expect(scopeParams(scope)).toEqual({ workspaces: "acme,beta" });
  });
});
