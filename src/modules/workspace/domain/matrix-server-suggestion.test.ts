import { describe, expect, it } from "vitest";
import { matrixServerName, shouldApplyMatrixServer, type MatrixServerSuggestion } from "./matrix-server-suggestion";

const found = (serverName: string): MatrixServerSuggestion => ({ serverName, homeserverUrl: `https://matrix.${serverName}`, source: "well-known" });

describe("matrixServerName", () => {
  it("takes the server name of a full Matrix ID", () => {
    expect(matrixServerName("@bot:Example.org")).toBe("example.org");
    expect(matrixServerName(" @bot:example.org:8448 ")).toBe("example.org:8448");
  });

  it("waits until the ID is complete", () => {
    expect(matrixServerName("@bot:exa")).toBe("");
    expect(matrixServerName("@bot")).toBe("");
    expect(matrixServerName("bot@example.org")).toBe("");
  });
});

describe("shouldApplyMatrixServer", () => {
  it("fills an empty field, and follows a new server name", () => {
    expect(shouldApplyMatrixServer({ suggestion: found("a.org"), appliedServerName: "", typed: false, current: "" })).toBe(true);
    expect(shouldApplyMatrixServer({ suggestion: found("b.org"), appliedServerName: "a.org", typed: false, current: "https://matrix.a.org" })).toBe(true);
  });

  it("keeps what the person typed, and the address already applied for that server name", () => {
    expect(shouldApplyMatrixServer({ suggestion: found("a.org"), appliedServerName: "", typed: true, current: "https://hs.a.org" })).toBe(false);
    expect(shouldApplyMatrixServer({ suggestion: found("a.org"), appliedServerName: "a.org", typed: false, current: "https://matrix.a.org" })).toBe(false);
  });
});
