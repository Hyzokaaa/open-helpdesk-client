import { describe, expect, it } from "vitest";
import { currentSlugOf, isMissingWorkspace, isSlugStale, rememberWorkspaceSlug } from "./workspace-slug-cache";

describe("What the app learned of a workspace address", () => {
  it("is asked once on arrival, then again in the background after a minute, so a rename elsewhere is followed", () => {
    expect(currentSlugOf("acme-cache")).toBeUndefined();
    expect(isSlugStale("acme-cache", 0)).toBe(true);
    rememberWorkspaceSlug("acme-cache", "acme-cache", 1_000);
    expect(currentSlugOf("acme-cache")).toBe("acme-cache");
    expect(isSlugStale("acme-cache", 30_000)).toBe(false);
    expect(isSlugStale("acme-cache", 62_000)).toBe(true);
    rememberWorkspaceSlug("acme-cache", "acme-new", 62_000);
    expect(currentSlugOf("acme-cache")).toBe("acme-new");
  });

  it("is kept as taken but asked again on the next page when the server could not answer", () => {
    rememberWorkspaceSlug("acme-offline", "acme-offline", 0);
    expect(currentSlugOf("acme-offline")).toBe("acme-offline");
    expect(isSlugStale("acme-offline", 1_000_000)).toBe(true);
  });
});

describe("A failed lookup of a workspace address", () => {
  it("means there is no workspace there for the caller only when the server says not found", () => {
    expect(isMissingWorkspace({ status: 404, message: "Workspace not found" })).toBe(true);
  });

  it("tells nothing when the connection failed or the server erred", () => {
    expect(isMissingWorkspace({ status: 0, message: "Connection lost" })).toBe(false);
    expect(isMissingWorkspace({ status: 500, message: "Request error" })).toBe(false);
    expect(isMissingWorkspace({ status: 403, message: "Forbidden" })).toBe(false);
    expect(isMissingWorkspace(new Error("boom"))).toBe(false);
    expect(isMissingWorkspace(undefined)).toBe(false);
  });
});
