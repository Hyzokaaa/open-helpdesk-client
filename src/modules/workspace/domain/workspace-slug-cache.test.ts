import { describe, expect, it } from "vitest";
import { currentSlugOf, isSlugStale, rememberWorkspaceSlug } from "./workspace-slug-cache";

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
});
