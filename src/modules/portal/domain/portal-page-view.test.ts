import { describe, expect, it } from "vitest";
import { portalPageView } from "./portal-page-view";

const base = { slug: "acme", loading: false, unavailable: false, notFound: false, hasInfo: true };

describe("portalPageView", () => {
  it("is not found at once when there is no workspace to ask about", () => {
    expect(portalPageView({ ...base, slug: undefined, loading: true, hasInfo: false })).toBe("not-found");
  });

  it("loads while the workspace's portal is asked for", () => {
    expect(portalPageView({ ...base, loading: true, hasInfo: false })).toBe("loading");
  });

  it("says when the workspace is unavailable or not found", () => {
    expect(portalPageView({ ...base, unavailable: true, hasInfo: false })).toBe("unavailable");
    expect(portalPageView({ ...base, notFound: true, hasInfo: false })).toBe("not-found");
    expect(portalPageView({ ...base, hasInfo: false })).toBe("not-found");
  });

  it("shows the portal once it is loaded", () => {
    expect(portalPageView(base)).toBe("ready");
  });
});
