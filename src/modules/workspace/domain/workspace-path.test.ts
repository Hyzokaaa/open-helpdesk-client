import { afterEach, describe, expect, it } from "vitest";
// Read as text through Vite: the client has no Node types (the deploy builds it on its own)
import app from "../../../App.tsx?raw";
import {
  WORKSPACE_PAGES, isShortWorkspacePath, portalPath, portalTicketPath, setDomainWorkspaceSlug, shortPathOnDomain,
  workspacePath, workspaceSlugOfPath,
  addressOnInstallation,
} from "./workspace-path";
import { canonicalPath, resolveAnalyticsRoute } from "@modules/analytics/domain/route-catalogue";

afterEach(() => setDomainWorkspaceSlug(null));

describe("Workspace addresses on the installation's own address", () => {
  it("keep the slug: the team under /dashboard/workspaces, the portal under /portal", () => {
    expect(workspacePath("acme", "tickets/1")).toBe("/dashboard/workspaces/acme/tickets/1");
    expect(workspacePath("acme")).toBe("/dashboard/workspaces/acme");
    expect(portalPath("acme")).toBe("/portal/acme");
    expect(portalPath("acme", "kb/article/x")).toBe("/portal/acme/kb/article/x");
    expect(portalPath(null)).toBe("/portal");
    expect(portalTicketPath("tok")).toBe("/portal/tickets/tok");
    expect(isShortWorkspacePath("/tickets")).toBe(false);
    expect(shortPathOnDomain("/dashboard/workspaces/acme/tickets")).toBeNull();
    expect(canonicalPath("/kb")).toBe("/kb");
  });
});

describe("Workspace addresses on its own domain", () => {
  it("put the team's pages and the portal at the root, without the slug; the private ticket link stays", () => {
    setDomainWorkspaceSlug("acme");
    expect(workspacePath("acme", "tickets/1")).toBe("/tickets/1");
    expect(workspacePath("acme", "/settings/general?x=1")).toBe("/settings/general?x=1");
    expect(workspacePath("acme")).toBe("/tickets");
    // Another workspace (a system admin's link) keeps its long address
    expect(workspacePath("globex", "tickets")).toBe("/dashboard/workspaces/globex/tickets");
    expect(portalPath("acme")).toBe("/");
    expect(portalPath(null, "kb")).toBe("/kb");
    expect(portalPath("acme", "kb/article/x")).toBe("/kb/article/x");
    expect(portalTicketPath("tok")).toBe("/portal/tickets/tok");
  });

  it("know which workspace a path is about", () => {
    setDomainWorkspaceSlug("acme");
    expect(isShortWorkspacePath("/tickets")).toBe(true);
    expect(isShortWorkspacePath("/members/u1")).toBe(true);
    expect(isShortWorkspacePath("/kb")).toBe(false);
    expect(isShortWorkspacePath("/portal/tickets/tok")).toBe(false);
    expect(workspaceSlugOfPath("/tickets/1")).toBe("acme");
    expect(workspaceSlugOfPath("/dashboard/workspaces/globex/tickets")).toBe("globex");
    expect(workspaceSlugOfPath("/dashboard/workspaces/new")).toBeNull();
    expect(workspaceSlugOfPath("/login")).toBeNull();
  });

  it("take every old address to where its page is now, but leave the private ticket link alone", () => {
    setDomainWorkspaceSlug("acme");
    expect(shortPathOnDomain("/dashboard/workspaces/acme/tickets/1")).toBe("/tickets/1");
    expect(shortPathOnDomain("/dashboard/workspaces/acme")).toBe("/tickets");
    // An old slug, once resolved to this workspace
    expect(shortPathOnDomain("/dashboard/workspaces/old-acme/members", "acme")).toBe("/members");
    expect(shortPathOnDomain("/dashboard/workspaces/globex/tickets")).toBeNull();
    expect(shortPathOnDomain("/portal")).toBe("/");
    expect(shortPathOnDomain("/portal/kb/billing")).toBe("/kb/billing");
    expect(shortPathOnDomain("/portal/acme")).toBe("/");
    expect(shortPathOnDomain("/portal/acme/kb/article/x")).toBe("/kb/article/x");
    expect(shortPathOnDomain("/portal/tickets/tok")).toBeNull();
    expect(shortPathOnDomain("/tickets")).toBeNull();
    expect(shortPathOnDomain("/login")).toBeNull();
  });

  it("report the short pages to analytics as the same pages anywhere else, never with the token", () => {
    setDomainWorkspaceSlug("acme");
    expect(resolveAnalyticsRoute("/tickets/123").pattern).toBe(resolveAnalyticsRoute("/dashboard/workspaces/x/tickets/123").pattern);
    expect(resolveAnalyticsRoute("/settings/general").pattern).toBe("/dashboard/workspaces/:workspaceSlug/settings/:section");
    expect(resolveAnalyticsRoute("/kb/article/x").pattern).toBe("/portal/kb/article/:articleSlug");
    expect(resolveAnalyticsRoute("/portal/tickets/s3cr3t-token").pattern).toBe("/portal/tickets/:portalToken");
    // The portal at the domain's root counts as the portal
    expect(canonicalPath("/")).toBe("/portal");
  });
});

describe("The same page on the installation's address", () => {
  const on = (address: string) => {
    const url = new URL(address, "https://help.acme.com");
    return addressOnInstallation(url, "acme");
  };

  it.each([
    // The team's pages, with what was asked of them
    ["/tickets/123?tab=notes#comment-4", "/dashboard/workspaces/acme/tickets/123?tab=notes#comment-4"],
    ["/settings/general", "/dashboard/workspaces/acme/settings/general"],
    // The portal and its articles, by today's and older addresses
    ["/", "/portal/acme"],
    ["/?mode=widget", "/portal/acme?mode=widget"],
    ["/kb/article/x", "/portal/acme/kb/article/x"],
    ["/portal", "/portal/acme"],
    ["/portal/kb/billing", "/portal/acme/kb/billing"],
    ["/portal/acme/kb", "/portal/acme/kb"],
    // What emails sent before carry: the same everywhere
    ["/portal/tickets/tok", "/portal/tickets/tok"],
    ["/invite/tok?x=1", "/invite/tok?x=1"],
    ["/reset-password?token=t", "/reset-password?token=t"],
    ["/dashboard/workspaces/acme/tickets/1", "/dashboard/workspaces/acme/tickets/1"],
    ["/auth/callback?code=c", "/auth/callback?code=c"],
    // Signing in still leads to the page that was asked for
    ["/login?redirect=%2Ftickets%2F5%3Fa%3D1", "/login?redirect=%2Fdashboard%2Fworkspaces%2Facme%2Ftickets%2F5%3Fa%3D1"],
    ["/login?redirect=https%3A%2F%2Fevil.example", "/login?redirect=https%3A%2F%2Fevil.example"],
    ["/login?redirect=%2F%2Fevil.example", "/login?redirect=%2F%2Fevil.example"],
  ])("%s is %s", (from, to) => expect(on(from)).toBe(to));
});

describe("The routes of the app", () => {
  const block = (start: string) => app.slice(app.indexOf(start), app.indexOf("\n}\n", app.indexOf(start)));
  const firstSegments = (text: string) => [...text.matchAll(/path="\/?([^"/:?]+)/g)].map((m) => m[1]);

  it("list the team's pages of a workspace as the routes hung under /dashboard/workspaces/:workspaceSlug and at its domain's root", () => {
    const pages = new Set(firstSegments(block("function workspaceRoutes(")));
    expect([...pages].sort()).toEqual([...WORKSPACE_PAGES].sort());
  });

  it("never give a public page at the root the name of one of the team's pages, which share the root on a workspace's own domain", () => {
    const routes = block("function AppRoutes()");
    const root = new Set([...routes.matchAll(/<Route path="\/([^"/:?*]+)/g)].map((m) => m[1]));
    for (const page of WORKSPACE_PAGES) expect(root.has(page)).toBe(false);
  });
});
