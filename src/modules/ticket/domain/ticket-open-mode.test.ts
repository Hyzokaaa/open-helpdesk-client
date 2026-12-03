import { describe, expect, it } from "vitest";
import { effectiveTicketOpenMode, isTicketOpenMode } from "./ticket-open-mode";

describe("effectiveTicketOpenMode", () => {
  it("takes the person's own choice first", () => {
    expect(effectiveTicketOpenMode("page", "panel", "panel")).toBe("page");
    expect(effectiveTicketOpenMode("panel", "page", "page")).toBe("panel");
  });

  it("falls back to the workspace, then the installation, then the full page", () => {
    expect(effectiveTicketOpenMode(null, "page", "panel")).toBe("page");
    expect(effectiveTicketOpenMode(null, null, "panel")).toBe("panel");
    expect(effectiveTicketOpenMode(undefined, undefined, undefined)).toBe("page");
  });

  it("ignores a mode it does not know", () => {
    expect(effectiveTicketOpenMode("tab", "page", "panel")).toBe("page");
    expect(effectiveTicketOpenMode(null, "Page", "unknown")).toBe("page");
    expect(isTicketOpenMode("modal")).toBe(false);
  });
});
