import { describe, expect, it } from "vitest";
import { workspaceMatches } from "./workspace-matches";

const ws = { name: "IT Support", slug: "it-support", customDomain: "helpdesk.acme.com" };

describe("workspaceMatches", () => {
  it("matches every workspace with an empty search", () => {
    expect(workspaceMatches(ws, "  ")).toBe(true);
  });

  it("finds by name, address or custom domain, ignoring case", () => {
    expect(workspaceMatches(ws, "support")).toBe(true);
    expect(workspaceMatches(ws, "IT-SUP")).toBe(true);
    expect(workspaceMatches(ws, "acme.com")).toBe(true);
  });

  it("leaves out a workspace that matches nothing, also one without a domain", () => {
    expect(workspaceMatches(ws, "billing")).toBe(false);
    expect(workspaceMatches({ ...ws, customDomain: null }, "acme")).toBe(false);
  });
});
