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

describe("workspaceMatches accents", () => {
  it("ignores accents on both sides", () => {
    const ws = { name: "Atención", slug: "atencion", customDomain: null };
    expect(workspaceMatches(ws, "atencion")).toBe(true);
    expect(workspaceMatches(ws, "ATENCIÓN")).toBe(true);
  });
});

describe("workspaceMatches look-alike letters", () => {
  it("treats letters that look the same as one", () => {
    expect(workspaceMatches({ name: "VlNTED", slug: "vlnted", customDomain: null }, "VINTED")).toBe(true);
    expect(workspaceMatches({ name: "WaIIetVault", slug: "walletvault-2", customDomain: null }, "wallet")).toBe(true);
    expect(workspaceMatches({ name: "VlNTED", slug: "vlnted", customDomain: null }, "billing")).toBe(false);
  });

  it("still finds a name as typed when folding would split it", () => {
    expect(workspaceMatches({ name: "DealerNode", slug: "dn", customDomain: null }, "dealern")).toBe(true);
  });
});
