import { describe, expect, it } from "vitest";
import { workspaceSlugOfPath } from "./workspace-suspension";

describe("workspaceSlugOfPath", () => {
  it("reads the workspace of an API path", () => {
    expect(workspaceSlugOfPath("/workspaces/acme/tickets")).toBe("acme");
    expect(workspaceSlugOfPath("workspaces/acme")).toBe("acme");
    expect(workspaceSlugOfPath("/workspaces/acme?x=1")).toBe("acme");
  });

  it("is none for paths that are not one workspace's", () => {
    expect(workspaceSlugOfPath("/workspaces/deleted")).toBeNull();
    expect(workspaceSlugOfPath("/users/me")).toBeNull();
    expect(workspaceSlugOfPath(undefined)).toBeNull();
  });
});
